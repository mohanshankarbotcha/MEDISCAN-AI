import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--color-canvas)',
        'canvas-soft': 'var(--color-canvas-soft)',
        'canvas-deep': 'var(--color-canvas-deep)',
        'surface-card': 'var(--color-surface-card)',
        'surface-strong': 'var(--color-surface-strong)',
        'surface-dark': 'var(--color-surface-dark)',
        'surface-dark-elevated': 'var(--color-surface-dark-elevated)',
        primary: 'var(--color-primary)',
        'primary-active': 'var(--color-primary-active)',
        ink: 'var(--color-ink)',
        body: 'var(--color-body)',
        'body-strong': 'var(--color-body-strong)',
        muted: 'var(--color-muted)',
        'muted-soft': 'var(--color-muted-soft)',
        'on-primary': 'var(--color-on-primary)',
        'on-dark': 'var(--color-on-dark)',
        'on-dark-soft': 'var(--color-on-dark-soft)',
        hairline: 'var(--color-hairline)',
        'hairline-soft': 'var(--color-hairline-soft)',
        'hairline-strong': 'var(--color-hairline-strong)',
        'gradient-mint': 'var(--gradient-mint)',
        'gradient-peach': 'var(--gradient-peach)',
        'gradient-lavender': 'var(--gradient-lavender)',
        'gradient-sky': 'var(--gradient-sky)',
        'gradient-rose': 'var(--gradient-rose)',
        'semantic-success': 'var(--semantic-success)',
        'semantic-warning': 'var(--semantic-warning)',
        'semantic-error': 'var(--semantic-error)',
      },
      fontFamily: {
        serif: ['var(--font-serif)', 'Newsreader', 'EB Garamond', 'Times New Roman', 'serif'],
        sans: ['var(--font-sans)', 'Inter', 'sans-serif'],
        mono: ['var(--font-mono)', 'JetBrains Mono', 'monospace'],
      },
      borderRadius: {
        xs: '4px',
        sm: '6px',
        md: '8px',
        lg: '12px',
        xl: '16px',
        xxl: '24px',
        pill: '9999px',
      },
      boxShadow: {
        'card-hover': '0 4px 16px rgba(0, 0, 0, 0.04)',
      },
    },
  },
  plugins: [],
};

export default config;
