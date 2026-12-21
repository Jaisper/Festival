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

// Sky (theme.sky, 2–4 colours flowing across a festival page) with gloss: a warm highlight at the top, a deep glow at
// the bottom edge and a soft vignette – like the glowing sun in the app icon. Shared with scripts/build.mjs.
const rgba = (hex, a) => `rgba(${[0, 2, 4].map((i) => parseInt(hex.slice(1 + i, 3 + i), 16)).join(', ')}, ${a})`;
// theme.skyGlow: the highlight's colour (default warm sun yellow); theme.skyDepth: the glow at the bottom edge (default violet).
export const gloss = (theme) => `radial-gradient(90% 55% at 20% -5%, ${rgba(theme.skyGlow ?? '#ffd65a', 0.42)}, transparent 60%), `
  + `radial-gradient(120% 70% at 100% 110%, ${rgba(theme.skyDepth ?? '#460a6e', 0.45)}, transparent 65%), `
  + 'radial-gradient(150% 110% at 50% 35%, transparent 55%, rgba(25, 0, 45, .28) 100%)';
// With a sky the cards get a soft sheen at the top.
export const CARD_GLOSS = 'linear-gradient(180deg, rgba(255, 255, 255, .16), rgba(255, 255, 255, 0) 60%)';
export const hasSky = (theme) => theme.sky?.length >= 2;
export const skyCss = (theme) => (hasSky(theme) ? `${gloss(theme)}, linear-gradient(165deg, ${theme.sky.join(', ')})` : 'none');
// With a sky, the sticky plan bar is see-through (blurred) instead of a solid block of --bg.
export const barBg = (theme) => `color-mix(in srgb, ${theme.bg} 45%, transparent)`;
