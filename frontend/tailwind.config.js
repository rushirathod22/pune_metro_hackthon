/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#070B16",
          900: "#0B1020",
          800: "#151C30",
          700: "#1D2640",
        },
        metro: {
          pink: "#E83E8C",
          magenta: "#B81768",
          neon: "#FF65B4",
          lavender: "#B99AFF",
          success: "#38D996",
          amber: "#FFBF69",
          muted: "#9CA3B8",
        },
      },
      fontFamily: {
        display: ['"Space Grotesk"', "Inter", "sans-serif"],
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
