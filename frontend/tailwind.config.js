/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#192238",
        muted: "#778198",
        line: "#e9edf3",
        canvas: "#f7f8fa",
        teal: "#0f9f8f",
      },
      boxShadow: { card: "0 8px 26px rgba(27, 39, 68, 0.045)" },
    },
  },
  plugins: [],
};
