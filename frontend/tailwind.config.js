/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        navy: {
          950: '#071224',
          900: '#0b1b34',
          800: '#122647',
          700: '#1c355e',
          100: '#e2e9f4',
          50: '#f1f5fb',
        },
        brand: {
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          500: '#1d4ed8',
          600: '#1e40af',
          700: '#1e3a8a',
          900: '#0b1b34',
        },
        accent: {
          50: '#f0fdfa',
          100: '#ccfbf1',
          200: '#99f6e4',
          500: '#0d9488',
          600: '#0f766e',
          700: '#115e59',
        },
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(11, 27, 52, 0.05), 0 1px 2px -1px rgba(11, 27, 52, 0.03)',
        'card-hover': '0 10px 24px -10px rgba(11, 27, 52, 0.12), 0 2px 6px -2px rgba(11, 27, 52, 0.05)',
        elevated: '0 16px 40px -16px rgba(11, 27, 52, 0.18), 0 4px 12px -4px rgba(11, 27, 52, 0.06)',
      },
    },
  },
  plugins: [],
};
