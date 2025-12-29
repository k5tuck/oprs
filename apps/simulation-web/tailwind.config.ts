import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        vacuum: {
          suppressed: '#3B82F6', // Blue - negative energy
          neutral: '#F3F4F6',    // Gray - zero energy
          enhanced: '#EF4444',   // Red - positive energy
        },
        navy: {
          50: '#e8f0f7',
          100: '#c5d9eb',
          200: '#9ebfde',
          300: '#77a5d0',
          400: '#5991c5',
          500: '#3b7dba',
          600: '#0a1d2e',   // Primary dark navy
          700: '#081825',
          800: '#06131c',
          900: '#04162a',   // Deep navy (background)
        },
        gold: {
          50: '#fdf8ef',
          100: '#f9eed7',
          200: '#f3dcac',
          300: '#ecc980',
          400: '#e4b554',
          500: '#d8a865',   // Primary gold
          600: '#c4924a',
          700: '#a47739',
          800: '#865e31',   // Bronze
          900: '#6a4a26',
        },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      fontFamily: {
        sans: ['var(--font-geist-sans)'],
        mono: ['var(--font-geist-mono)'],
      },
    },
  },
  plugins: [],
};

export default config;
