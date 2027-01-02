/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        cream: '#F9F8F3',
        forest: '#0A3631',
        teal: '#005F56',
        leaf: '#76B82A',
        zenvego: {
          50: '#F9F8F3',
          100: '#eef4ef',
          200: '#cfe3da',
          500: '#76B82A',
          600: '#005F56',
          700: '#005F56',
          800: '#0A3631',
          900: '#0A3631',
        },
        harvest: {
          50: '#fff5ee',
          100: '#fde5d3',
          500: '#F37021',
          600: '#EA6E30',
        },
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'system-ui', '-apple-system', 'sans-serif'],
        editorial: ['Newsreader', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
};
