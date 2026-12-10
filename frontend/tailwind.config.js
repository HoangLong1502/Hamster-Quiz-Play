/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#1b1024',
        felt: '#1f6b45',
        gold: '#ffd166',
        clay: '#c46b3a',
      },
      boxShadow: {
        cabinet: '0 24px 60px rgba(20, 8, 30, 0.35)',
      },
    },
  },
  plugins: [],
};
