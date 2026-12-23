library(plumber)
library(jsonlite)

`%||%` <- function(value, fallback) {
  if (is.null(value) || length(value) == 0) fallback else value
}

forecast_handler <- function(req, res) {
  body <- tryCatch(fromJSON(req$postBody, simplifyVector = FALSE), error = function(e) NULL)
  series <- body$series
  horizon <- as.integer(body$horizon %||% 14)
  if (is.null(series) || length(series) == 0 || is.na(horizon) || horizon < 1 || horizon > 90) {
    res$status <- 400
    return(list(error = "Provide a non-empty series and a horizon from 1 to 90."))
  }

  dates <- as.Date(vapply(series, function(point) as.character(point$date), character(1)))
  values <- vapply(series, function(point) as.numeric(point$revenue), numeric(1))
  valid <- !is.na(dates) & is.finite(values)
  dates <- dates[valid]
  values <- values[valid]
  if (length(values) == 0) {
    res$status <- 400
    return(list(error = "Series must contain valid dates and finite revenue values."))
  }

  # A linear trend with a residual interval keeps the endpoint deterministic and dependency-light.
  x <- seq_along(values)
  fit <- if (length(values) >= 2) lm(values ~ x) else NULL
  future_x <- seq(length(values) + 1, length(values) + horizon)
  point <- if (is.null(fit)) rep(values[[1]], horizon) else as.numeric(predict(fit, newdata = data.frame(x = future_x)))
  residual_sd <- if (is.null(fit)) 0 else stats::sd(residuals(fit), na.rm = TRUE)
  if (!is.finite(residual_sd)) residual_sd <- 0
  width <- 1.96 * residual_sd * sqrt(seq_len(horizon))
  future_dates <- seq(max(dates) + 1, by = "day", length.out = horizon)
  list(
    currency = body$currency %||% "INR",
    forecast = lapply(seq_len(horizon), function(i) {
      list(
        date = format(future_dates[[i]], "%Y-%m-%d"),
        estimate = round(point[[i]], 2),
        lower = round(point[[i]] - width[[i]], 2),
        upper = round(point[[i]] + width[[i]], 2)
      )
    })
  )
}

anomalies_handler <- function(req, res) {
  body <- tryCatch(fromJSON(req$postBody, simplifyVector = FALSE), error = function(e) NULL)
  series <- body$series
  if (is.null(series) || length(series) == 0) {
    res$status <- 400
    return(list(error = "Provide a non-empty series."))
  }
  dates <- vapply(series, function(point) as.character(point$date), character(1))
  values <- vapply(series, function(point) as.numeric(point$revenue), numeric(1))
  parsed_dates <- as.Date(dates)
  valid <- is.finite(values) & !is.na(parsed_dates)
  dates <- dates[valid]
  dates <- format(parsed_dates[valid], "%Y-%m-%d")
  values <- values[valid]
  if (length(values) == 0) {
    res$status <- 400
    return(list(error = "Series must contain finite revenue values."))
  }

  spread <- stats::sd(values)
  z <- if (is.finite(spread) && spread > 0) abs((values - mean(values)) / spread) else rep(0, length(values))
  quartiles <- stats::quantile(values, c(0.25, 0.75), names = FALSE)
  iqr <- quartiles[[2]] - quartiles[[1]]
  outside_iqr <- if (iqr > 0) values < quartiles[[1]] - 1.5 * iqr | values > quartiles[[2]] + 1.5 * iqr else rep(FALSE, length(values))
  indices <- which(z > 2 | outside_iqr)
  list(
    currency = body$currency %||% "INR",
    anomalies = lapply(indices, function(i) {
      severity <- if (z[[i]] >= 3) "HIGH" else if (z[[i]] >= 2.5) "MEDIUM" else "LOW"
      reason <- if (outside_iqr[[i]]) "Revenue is outside the 1.5× IQR range." else paste0("Revenue is ", round(z[[i]], 2), " standard deviations from the mean.")
      list(date = dates[[i]], value = values[[i]], severity = severity, reason = reason)
    })
  )
}

#* Forecast daily revenue
#* @post /forecast
#* @serializer json
function(req, res) forecast_handler(req, res)

#* Detect revenue anomalies
#* @post /anomalies
#* @serializer json
function(req, res) anomalies_handler(req, res)
