FROM r-base:4.3.3
RUN R -e "install.packages(c('plumber', 'jsonlite'), repos='https://cloud.r-project.org')"
WORKDIR /app
COPY plumber.R .
EXPOSE 8001
CMD ["R", "-e", "pr <- plumber::plumb('plumber.R'); pr$run(host='0.0.0.0', port=8001)"]
