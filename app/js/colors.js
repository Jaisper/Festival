// Colour helpers without DOM (testable in Node). Festival pages pick, per festival, the first of its own colours that
// is readable where it is used – fx gold times on dark cards, but not on a light scheme (constitution VI: WCAG AA).
export function luminance(hex) {
  const n = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export const firstReadable = (on, candidates, min = 4.5) => candidates.find((c) => c && contrast(c, on) >= min) ?? candidates.at(-1);

// --time: play times and small highlights on cards; --pop: accent text on the page background.
export function inks(theme) {
  return {
    time: firstReadable(theme.surface, [theme.highlight, theme.accent, theme.onSurface ?? theme.text]),
    pop: firstReadable(theme.bg, [theme.accent, theme.highlight, theme.text]),
  };
}
