import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: { sans: ["Plus Jakarta Sans", "system-ui", "sans-serif"] },
      colors: {
        brand: {
          navy: "#11224D", navyHover: "#1B3168", teal: "#1A88B8", mint: "#5FD39D",
          lime: "#E2F952", ice: "#DCF0FF", shell: "#F3F5F8", outer: "#E2E6EC",
          card: "#FFFFFF", muted: "#64748B", border: "#E5E9F0",
        },
      },
      borderRadius: { bento: "24px", shell: "32px" },
      boxShadow: { shell: "0 25px 60px rgba(16,33,75,0.12)" },
      keyframes: {
        slideUp: { "0%": { opacity: "0", transform: "translateY(16px)" }, "100%": { opacity: "1", transform: "translateY(0)" } },
      },
      animation: { slideUp: "slideUp 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards" },
    },
  },
  plugins: [],
} satisfies Config;
