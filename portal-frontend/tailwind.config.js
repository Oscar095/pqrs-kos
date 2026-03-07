/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: "var(--color-primary)",
        secondary: "var(--color-secondary)",
        bgLight: "var(--color-bg-light)",
        borderLight: "var(--color-border)",
        textMain: "var(--color-text-main)",
        textMuted: "var(--color-text-muted)",
        slaDanger: "var(--color-sla-danger)",
        slaWarning: "var(--color-sla-warning)",
        slaSafe: "var(--color-sla-safe)",
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
