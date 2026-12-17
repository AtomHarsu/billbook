import type { Config } from "tailwindcss";

/**
 * The palette is drawn from the subject: a bound account ledger on a desk.
 * Navy and blue (from the Nvoice logo) are the brand ink, a cool grey-blue is the desk, paper is white, orange is the accent, and colour elsewhere only ever encodes money state —
 * red for overdue, ochre for what you owe.
 */
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#EEF2F8",
        paper: "#FFFFFF",
        ink: {
          DEFAULT: "#0C2240",
          soft: "#3B506E",
          muted: "#667892",
          faint: "#98A6BC",
        },
        rule: {
          DEFAULT: "#D9E1EE",
          soft: "#E6EBF4",
          strong: "#C0CCDF",
        },
        bottle: {
          50: "#EAF3FD",
          100: "#CFE3F9",
          200: "#93C0F1",
          600: "#0173DE",
          700: "#0159B5",
          800: "#012F64",
          900: "#012751",
        },
        accent: {
          DEFAULT: "#FF8904",
          soft: "#FFF1E0",
          dark: "#B35A00",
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
        lift: "0 1px 2px rgba(1,39,81,.05), 0 8px 24px -12px rgba(1,39,81,.18)",
        float: "0 24px 60px -24px rgba(1,39,81,.45)",
      },
    },
  },
  plugins: [],
};

export default config;
