export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: { extend: { colors: {
    bg: "var(--bg)", card: "var(--card)", ink: "var(--text)", muted: "var(--muted)", line: "var(--border)",
    purple: "#8B3DFF", mint: "#3DDC97", lav: "#C9B8FF",
  }, fontFamily: { sans: ["Inter", "system-ui", "sans-serif"] } } },
};
