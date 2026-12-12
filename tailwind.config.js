/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'rgb(var(--color-surface-rgb, 247 245 240) / <alpha-value>)',
        linen: '#EFECE4',
        stone: '#E5E0D6',
        ink: 'rgb(var(--color-primary-rgb, 20 20 19) / <alpha-value>)',
        muted: '#615E57',
        hairline: '#DDD8CE',
        accent: 'rgb(var(--color-accent-rgb, 122 92 67) / <alpha-value>)',
      },
      fontFamily: {
        display: ['var(--font-display, "Cormorant Garamond")', 'Georgia', 'serif'],
        sans: ['var(--font-body, "Inter")', 'system-ui', '-apple-system', 'sans-serif'],
      },
      letterSpacing: {
        editorial: '0.16em',
        widecaps: '0.22em',
      },
    },
  },
  plugins: [],
};
