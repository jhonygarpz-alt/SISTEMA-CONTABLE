import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        petroleo: { DEFAULT: "#084461", 50: "#e7f0f5", 100: "#cfe1eb", 600: "#0a5578", 700: "#084461", 800: "#07354E", 900: "#052638" },
        marino: "#07354E",
        institucional: { DEFAULT: "#80BF42", 50: "#f2f8ea", 100: "#e3f1d2", 600: "#6aa632", 700: "#548427" },
        nube: "#EDF2F6",
      },
      fontFamily: { sans: ["Inter", "Segoe UI", "Roboto", "Helvetica Neue", "Arial", "system-ui", "sans-serif"] },
      boxShadow: {
        card: "0 1px 2px rgba(7,53,78,.06), 0 4px 16px rgba(7,53,78,.06)",
        elevated: "0 10px 30px rgba(7,53,78,.15)",
      },
      keyframes: {
        "fade-in": { from: { opacity: "0", transform: "translateY(4px)" }, to: { opacity: "1", transform: "none" } },
      },
      animation: { "fade-in": "fade-in .25s ease-out" },
    },
  },
  plugins: [],
} satisfies Config;
