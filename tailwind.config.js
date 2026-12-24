import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url)).split('\\').join('/');

/** @type {import('tailwindcss').Config} */
export default {
  content: [`${here}index.html`, `${here}src/**/*.{ts,tsx}`],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        navy: '#13233F',
        ink: 'rgb(var(--c-bg) / <alpha-value>)',
        card: 'var(--card)',
        surface: 'var(--surface)',
        raised: 'var(--raised)',
        line: 'var(--line)',
        fg: 'rgb(var(--c-fg) / <alpha-value>)',
        muted: 'rgb(var(--c-muted) / <alpha-value>)',
        accent: 'rgb(var(--c-accent) / <alpha-value>)',
        'accent-fg': 'rgb(var(--c-accent-fg) / <alpha-value>)',
        'accent-text': 'rgb(var(--c-accent-text) / <alpha-value>)',
        slate2: '#3E5C76',
        b1: '#3E5C76',
        b2: '#C4622D',
        b3: '#2F8F83',
        b4: '#D4A72C',
        data: 'rgb(var(--c-data) / <alpha-value>)',
        ok: 'rgb(var(--c-ok) / <alpha-value>)',
        warn: 'rgb(var(--c-warn) / <alpha-value>)',
        bad: 'rgb(var(--c-bad) / <alpha-value>)',
      },
      // Nada por debajo de 14 px: se lee de pie, con prisa y con el teléfono en el piso.
      fontSize: { xs: ['14px', '19px'], sm: ['15px', '21px'] },
      fontFamily: {
        // En iPhone y Mac se ve con SF Pro (la fuente del sistema de Apple); Inter queda de respaldo.
        sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', '"Inter Variable"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
