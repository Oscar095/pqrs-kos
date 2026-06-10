/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // "white" representa el color de primer plano del tema: blanco en dark,
        // slate oscuro en light. Así bg-white/5, text-white, border-white/10, etc.
        // se invierten solos al cambiar de tema.
        white: 'rgb(var(--white-rgb) / <alpha-value>)',
        primary: '#009FE3',
        'primary-dark': '#0080b8',
        'primary-light': '#38bdf8',
        secondary: '#F28C30',
        'secondary-dark': '#d97518',
        surface: {
          DEFAULT: '#111827',
          light: '#1e293b',
          lighter: '#334155',
        },
        borderDark: 'rgb(var(--white-rgb) / 0.08)',
        textMain: 'var(--text-main)',
        textMuted: 'var(--text-muted)',
        textDim: 'var(--text-dim)',
        slaDanger: '#EF4444',
        slaWarning: '#F59E0B',
        slaSafe: '#10B981',
      },
      fontFamily: {
        sans: ['Outfit', 'system-ui', '-apple-system', 'sans-serif'],
      },
      borderRadius: {
        'kos': '16px',
      },
      boxShadow: {
        'glass': '0 8px 32px rgba(0, 0, 0, 0.25)',
        'card': '0 4px 24px rgba(0, 0, 0, 0.2)',
        'glow-blue': '0 0 30px rgba(0, 159, 227, 0.15)',
        'glow-orange': '0 0 30px rgba(242, 140, 48, 0.12)',
      },
    },
  },
  plugins: [],
}
