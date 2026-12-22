/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        dashboard: [
          '"Noto Sans"',
          '"Noto Sans Tamil"',
          '"Noto Sans Devanagari"',
          '"Noto Sans Telugu"',
          '"Noto Sans Kannada"',
          '"Noto Sans Malayalam"',
          'sans-serif'
        ],
      },
      colors: {
        brand: {
          50: '#EEF2FF',
          100: '#E0E7FF',
          200: '#C7D2FE',
          300: '#A5B4FC',
          400: '#818CF8',
          500: '#5B5CE6',
          600: '#4F46E5',
          700: '#4338CA',
          800: '#3730A3',
          900: '#312E81',
        },
        surface: {
          chrome: '#F5F6F8',
          subnav: '#F7F7F9',
          canvas: '#FAFAFC',
          card: '#FFFFFF',
          track: '#F4F5F7',
        },
        hairline: {
          DEFAULT: '#EAECEF',
          subtle: '#F0F1F4',
          input: '#E5E7EB',
        },
        slate: {
          850: '#151e2e',
          950: '#020617'
        }
      }
    },
  },
  plugins: [],
}
