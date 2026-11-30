/** @type {import('tailwindcss').Config} */

/*
 * "Barbershop in daylight" — a light theme built from the barber pole itself:
 * paper-white ground, pure white cards, ink text, pole blue for action,
 * pole red for the brand stripe and alerts, green for money in.
 *
 * The page markup was authored dark-first (light text on dark cards). Rather
 * than rewrite hundreds of classes, every colour scale below is FLIPPED
 * (50 ↔ 950, 100 ↔ 900 …): `text-slate-200` on `bg-slate-900` therefore renders
 * as dark text on a light surface, and `text-emerald-400` becomes a
 * readable deep green on white. Scales are written in natural order and
 * flipped by `flip()`.
 */
const flip = (scale) => {
  const keys = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
  return Object.fromEntries(keys.map((k, i) => [k, scale[keys[keys.length - 1 - i]]]))
}

// Natural order: 50 = lightest … 950 = darkest
const paper = {
  50: '#fcfbf9', 100: '#f4f2ee', 200: '#e7e4de', 300: '#d3cfc7', 400: '#aaa59c',
  500: '#7a766e', 600: '#5b5853', 700: '#44423e', 800: '#2e2d2a', 900: '#1f1e1c', 950: '#141412',
}
const poleBlue = {
  50: '#eef2fc', 100: '#dbe3f8', 200: '#b9c8f0', 300: '#8fa6e4', 400: '#5f7fd4',
  500: '#3656bd', 600: '#2a449f', 700: '#233a85', 800: '#1e3169', 900: '#1a2a55', 950: '#111b38',
}
const poleRed = {
  50: '#fdf0ee', 100: '#fbdcd7', 200: '#f6b9b0', 300: '#ee8d80', 400: '#e2604f',
  500: '#cf3e2c', 600: '#b03222', 700: '#8e2a1e', 800: '#6d231a', 900: '#4d1b15', 950: '#2b0e0a',
}
const green = {
  50: '#ecf7f0', 100: '#d3eedd', 200: '#a9dcbc', 300: '#76c495', 400: '#45a96f',
  500: '#2b8c55', 600: '#227146', 700: '#1d5a39', 800: '#19462f', 900: '#133524', 950: '#0a1f15',
}
const teal = {
  50: '#eaf6f8', 100: '#cfeaf0', 200: '#a3d5e0', 300: '#6eb9cb', 400: '#3f9bb2',
  500: '#237f97', 600: '#1c677c', 700: '#195364', 800: '#16424f', 900: '#12333d', 950: '#0a1e24',
}
const violet = {
  50: '#f5f0fb', 100: '#e9def6', 200: '#d3bdec', 300: '#b694de', 400: '#9b6ecd',
  500: '#8150b6', 600: '#6a3f97', 700: '#55337a', 800: '#40275c', 900: '#2d1c41', 950: '#1a1026',
}
const saffron = {
  50: '#fdf7e8', 100: '#faebc4', 200: '#f4d68a', 300: '#ecbc52', 400: '#e0a22c',
  500: '#c4861b', 600: '#a06c15', 700: '#7e5513', 800: '#5d3f11', 900: '#3f2b0c', 950: '#231806',
}

const N = flip(paper)
const B = flip(poleBlue)
const R = flip(poleRed)
const G = flip(green)
const T = flip(teal)
const V = flip(violet)
const Y = flip(saffron)

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Flipped on purpose: "white" text means ink, "black" text means white.
        white: '#1b1a18',
        black: '#ffffff',
        slate: N, gray: N, zinc: N, neutral: N, stone: N,
        amber: B, orange: B, indigo: B,     // primary action — pole blue
        red: R, rose: R,                    // alerts, losses, brand stripe
        emerald: G, green: G, teal: G, lime: G,
        blue: T, sky: T, cyan: T,           // secondary data
        purple: V, violet: V, pink: V, fuchsia: V,
        yellow: Y,                          // warnings / pending
        // Surfaces (not flipped — named by role)
        ink: {
          950: '#f6f4f0', // page background (paper)
          900: '#ffffff', // chrome: sidebar, header
          800: '#ffffff', // cards
          700: '#f1eee8', // hover / raised
          600: '#e5e1d9', // hairlines
          500: '#d4cfc5', // strong hairlines
        },
        primary: { DEFAULT: '#f6f4f0', light: '#ffffff' },
        secondary: '#ffffff',
        accent: '#3656bd',
        surface: '#ffffff',
        border: '#e5e1d9',
      },
      fontFamily: {
        sans: ['"IBM Plex Sans Arabic"', 'system-ui', 'sans-serif'],
        display: ['"Reem Kufi"', '"IBM Plex Sans Arabic"', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
        arabic: ['"IBM Plex Sans Arabic"', 'sans-serif'],
      },
      // The fonts ship up to 700; heavier classes would be faux-bolded.
      fontWeight: { extrabold: '700', black: '700' },
      borderRadius: {
        lg: '6px',
        xl: '8px',
        '2xl': '10px',
        '3xl': '14px',
      },
      boxShadow: {
        sm: '0 1px 2px rgba(20, 20, 18, 0.05)',
        DEFAULT: '0 1px 3px rgba(20, 20, 18, 0.07), 0 1px 2px rgba(20, 20, 18, 0.04)',
        md: '0 4px 10px -4px rgba(20, 20, 18, 0.10)',
        lg: '0 10px 24px -10px rgba(20, 20, 18, 0.14)',
        xl: '0 18px 36px -14px rgba(20, 20, 18, 0.18)',
        '2xl': '0 28px 56px -20px rgba(20, 20, 18, 0.25)',
      },
    },
  },
  plugins: [],
}
