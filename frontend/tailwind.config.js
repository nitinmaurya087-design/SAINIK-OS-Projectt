/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#0B1220",
          900: "#111A2C",
          800: "#172235",
          700: "#1F2D45",
        },
        gold: {
          DEFAULT: "#C8A96B",
          hover: "#D6BA82",
        },
        ivory: "#F5F2EB",
        muted: "#94A3B8",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};
