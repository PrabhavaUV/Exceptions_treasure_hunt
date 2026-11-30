/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        dm: {
          navy: '#1B365D',
          'navy-dark': '#0F1E36',
          'navy-light': '#274B7E',
          gold: '#D4AF37',
          'gold-bright': '#F5C542',
          paper: '#F8FAFC',
        },
      },
    },
  },
  plugins: [],
};
