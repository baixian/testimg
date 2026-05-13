import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          bg: "rgb(var(--color-ink-bg) / <alpha-value>)",
          surface: "rgb(var(--color-ink-surface) / <alpha-value>)",
          elevated: "rgb(var(--color-ink-elevated) / <alpha-value>)",
          modal: "rgb(var(--color-ink-modal) / <alpha-value>)",
          border: "rgb(var(--color-ink-border) / <alpha-value>)",
          text: "rgb(var(--color-ink-text) / <alpha-value>)",
          sub: "rgb(var(--color-ink-sub) / <alpha-value>)",
          muted: "rgb(var(--color-ink-muted) / <alpha-value>)"
        },
        accent: {
          DEFAULT: "rgb(var(--color-accent) / <alpha-value>)",
          hi: "rgb(var(--color-accent-hi) / <alpha-value>)"
        },
        ivory: "rgb(var(--color-ivory) / <alpha-value>)",
        warn: "rgb(245 158 11 / <alpha-value>)",
        err: "rgb(239 68 68 / <alpha-value>)"
      },
      fontFamily: {
        sans: ["Inter", "\"Noto Sans SC\"", "system-ui", "sans-serif"],
        display: ["Fraunces", "\"Source Serif 4\"", "\"Noto Serif SC\"", "Georgia", "serif"],
        mono: ["\"JetBrains Mono\"", "ui-monospace", "monospace"]
      },
      borderRadius: {
        ctrl: "6px"
      },
      boxShadow: {
        subtle: "var(--shadow-subtle)",
        card: "var(--shadow-card)",
        raised: "var(--shadow-raised)",
        overlay: "var(--shadow-overlay)",
        glow: "var(--shadow-glow)"
      },
      transitionTimingFunction: {
        layout: "cubic-bezier(0.16, 1, 0.3, 1)"
      },
      backgroundImage: {
        "hero-radial":
          "radial-gradient(circle at top, rgb(var(--color-accent) / 0.14), transparent 34%), radial-gradient(circle at 80% 20%, rgb(var(--color-accent-hi) / 0.08), transparent 22%)",
        "grid-fine":
          "linear-gradient(to right, var(--grid-line) 1px, transparent 1px), linear-gradient(to bottom, var(--grid-line) 1px, transparent 1px)"
      },
      backgroundSize: {
        grid: "32px 32px"
      }
    }
  },
  plugins: []
};

export default config;
