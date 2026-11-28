/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#4169E1",
          deep: "#2447B8",
          soft: "#5B8DEF",
        },
      },
    },
  },
  plugins: [],
};
