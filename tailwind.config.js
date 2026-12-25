/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        accent: {
          DEFAULT: '#ED5564',
          hover: '#FF6B7A',
          dark: '#D94352',
          light: 'rgba(237, 85, 100, 0.15)',
        },
        surface: {
          dark: '#0A0A0A',
          card: 'rgba(24, 24, 27, 0.45)',
          glass: 'rgba(18, 18, 18, 0.55)',
          header: 'rgba(12, 12, 14, 0.75)',
          border: 'rgba(255, 255, 255, 0.08)',
          highlight: 'rgba(255, 255, 255, 0.12)',
        }
      },
      borderRadius: {
        'liquid': '24px',
        'liquid-lg': '28px',
      },
      backdropBlur: {
        'liquid': '48px',
        'liquid-heavy': '64px',
      },
      boxShadow: {
        'liquid': '0 8px 32px 0 rgba(0, 0, 0, 0.37)',
        'specular': 'inset 0 1px 1px 0 rgba(255, 255, 255, 0.15)',
        'glow': '0 0 24px -4px rgba(237, 85, 100, 0.4)',
      }
    },
  },
  plugins: [],
}
