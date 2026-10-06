/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        night: {
          bg: "#0D1321",
          panel: "#151B2E",
          border: "#2A3350",
          text: "#EDEFF5",
          muted: "#9AA2BC",
          faint: "#8890A8",
          dim: "#5B6484",
        },
        amber: "#E9B872",
        amberLight: "#F2E4C9",
        violet: "#8C7AE6",
        rose: "#D88C9A",
        teal: "#6FA8A0",
        blue: "#7C93C3",
      },
      fontFamily: {
        display: ["Fraunces", "Georgia", "serif"],
        body: ["Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
