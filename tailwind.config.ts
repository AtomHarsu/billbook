import type { Config } from "tailwindcss";

/**
 * The palette is drawn from the subject: a bound account ledger on a desk.
 * Deep teal is the brand ink, sand is the desk, paper is warm white, and colour elsewhere only ever encodes money state —
 * red for overdue, ochre for what you owe.
 */
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#F0EEE7",
        paper: "#FFFEFB",
        ink: {
          DEFAULT: "#14282B",
          soft: "#3F5457",
          muted: "#6C7F81",
          faint: "#9AA8A9",
        },
        rule: {
          DEFAULT: "#DEDBD0",
          soft: "#E9E6DC",
          strong: "#C9C5B8",
        },
        bottle: {
          50: "#EAF3F4",
          100: "#CFE4E7",
          200: "#9CC6CC",
          600: "#0E5560",
          700: "#0B454E",
          800: "#08353C",
          900: "#052428",
        },
        signal: {
          red: "#B8422E",
          redsoft: "#FAEDE9",
          ochre: "#94620F",
          ochresoft: "#FBF3E3",
          green: "#2D7D62",
        },
      },
      fontFamily: {
        sans: ["'Instrument Sans Variable'", "system-ui", "sans-serif"],
        serif: ["'Newsreader Variable'", "Georgia", "serif"],
      },
      fontSize: {
        // One extra step below xs, for ledger annotations.
        "2xs": ["0.6875rem", { lineHeight: "1rem" }],
      },
      borderRadius: {
        // Small, consistent radii. Elevation is reserved for things that
        // genuinely float (modals, the mobile compose button).
        DEFAULT: "4px",
        md: "5px",
        lg: "6px",
        xl: "8px",
      },
      boxShadow: {
        lift: "0 1px 2px rgba(20,40,43,.05), 0 8px 24px -12px rgba(20,40,43,.18)",
        float: "0 24px 60px -24px rgba(5,36,40,.45)",
      },
    },
  },
  plugins: [],
};

export default config;
