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
// Plasma (theme.plasma, 2–4 colours): soft shapes drifting slowly around behind the page on its own background (bg) –
// each colour one shape, moved by the CSS animation »plasma« (still for prefers-reduced-motion).
export const hasPlasma = (theme) => theme.plasma?.length >= 2;
const PLASMA_SIZES = ['75vmax 60vmax', '60vmax 75vmax', '85vmax 55vmax', '55vmax 70vmax'];
// theme.plasmaSoft: blurry patches that melt into each other instead of shapes with a clear edge.
export const plasmaCss = (theme) => [...theme.plasma.map((c) => `radial-gradient(closest-side, ${c}, ${c} ${theme.plasmaSoft ? 20 : 78}%, ${rgba(c, 0)})`),
  `linear-gradient(${theme.bg}, ${theme.bg})`].join(', ');
export const plasmaSize = (theme) => [...theme.plasma.map((_, i) => PLASMA_SIZES[i]), '100% 100%'].join(', ');
export const hasSky = (theme) => theme.sky?.length >= 2 || hasPlasma(theme);
export const skyCss = (theme) => (hasPlasma(theme) ? plasmaCss(theme)
  : theme.sky?.length >= 2 ? `${gloss(theme)}, linear-gradient(165deg, ${theme.sky.join(', ')})` : 'none');
// theme.bgImage: one picture covering the page behind the content instead of sky/plasma, under a warm dark veil so
// white text keeps its contrast. theme.bgDrift: the picture zooms and glides very slowly (40 s each way, a transform –
// smooth and sharp on phones); still with prefers-reduced-motion. Returned as a CSS rule (not a custom property), so
// the url resolves against base – an absolute or page-relative folder.
// theme.bgVeil: the veil's colour (hex; default warm dark brown) – .38 over the page, .5 behind the genre map.
const veilRgb = (theme) => (theme.bgVeil ? [1, 3, 5].map((i) => parseInt(theme.bgVeil.slice(i, i + 2), 16)).join(', ') : '60, 12, 0');
const veil = (theme) => `linear-gradient(rgba(${veilRgb(theme)}, .38), rgba(${veilRgb(theme)}, .38))`;
export const BG_VEIL = veil({});
const DRIFT = '@keyframes bg-drift{0%{transform:translateZ(0) scale(1.04) translate(0,0)}50%{transform:translateZ(0) scale(1.1) translate(-1.5%,1%)}100%{transform:translateZ(0) scale(1.05) translate(1.5%,-1%)}}';
export const bgImageCss = (theme, base) => (!theme.bgImage ? ''
  : `body[data-festival]::after{top:0;right:0;bottom:0;left:0;width:auto;height:auto;min-height:100lvh;transform:translateZ(0);`
    + `animation:${theme.bgDrift ? 'bg-drift 40s ease-in-out infinite alternate' : 'none'};`
    + `background:${veil(theme)}, url("${base}${theme.bgImage}") center / cover no-repeat, ${theme.bg}}`
    + (theme.bgImageWide ? `@media (min-aspect-ratio: 1/1){body[data-festival]::after{background:${veil(theme)}, url("${base}${theme.bgImageWide}") center / cover no-repeat, ${theme.bg}}}` : '')
    + (theme.bgVeil ? `:root{--net-veil:rgba(${veilRgb(theme)}, .5)}` : '')
    + (theme.bgDrift ? `${DRIFT}@media (prefers-reduced-motion: reduce){body[data-festival]::after{animation:none}}` : ''));
// CSS variables that start the drift (none without plasma).
export const motionVars = (theme) => (hasPlasma(theme) ? {
  'sky-motion': 'plasma', 'sky-swirl': 'plasma-swirl', 'sky-size': plasmaSize(theme),
  'sky-box': '160vmax', 'sky-top': 'calc(50vh - 80vmax)', 'sky-left': 'calc(50vw - 80vmax)',
} : {});
// With a sky, the sticky plan bar is see-through (blurred) instead of a solid block of --bg.
export const barBg = (theme) => `color-mix(in srgb, ${theme.bg} 45%, transparent)`;
