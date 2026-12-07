/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './js/**/*.js'],
  theme: {
    extend: {
      colors: {
        fresco: '#F3EFE6',
        parchment: '#EAE2D3',
        ivory: '#FAF7F2',
        ink: '#181412',
        bordeaux: '#3A1212',
        venetian: '#162432',
        brass: '#C59B5F',
        terracotta: '#B84A24'
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'sans-serif']
      }
    }
  },
  plugins: []
};
