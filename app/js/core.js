// Shared core: data loading, theming, dates, service worker.
import { inks, skyCss, barBg, CARD_GLOSS, hasSky, motionVars, bgImageCss } from './colors.js';

export const BASE = document.body.dataset.base ?? './';

export async function loadFestivals() {
  const res = await fetch(`${BASE}data/festivals.json`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Kunne ikke hente festivaldata (${res.status})`);
  return (await res.json()).festivals;
}

const THEME_KEYS = { brand: 'brand', onBrand: 'on-brand', bg: 'bg', surface: 'surface', text: 'text', muted: 'muted', accent: 'accent', onAccent: 'on-accent', highlight: 'highlight', mark: 'mark', onSurface: 'on-surface', mutedOnSurface: 'on-surface-muted' };

const withDefaults = (theme) => ({ ...theme, onSurface: theme.onSurface ?? theme.text, mutedOnSurface: theme.mutedOnSurface ?? theme.muted });

// theme.sky: 2–4 colours flowing across the page (schema: hex only).
export function themeStyle(theme) {
  theme = withDefaults(theme);
  const { time, pop } = inks(theme);
  return [`--sky:${skyCss(theme)}`, ...Object.entries(motionVars(theme)).map(([k, v]) => `--${k}:${v}`), ...Object.entries(THEME_KEYS).filter(([k]) => theme[k]).map(([k, css]) => `--${css}:${theme[k]}`), `--time:${time}`, `--pop:${pop}`].join(';');
}

export function applyTheme(theme) {
  theme = withDefaults(theme);
  for (const [k, css] of Object.entries(THEME_KEYS)) {
    if (theme[k]) document.documentElement.style.setProperty(`--${css}`, theme[k]);
    else document.documentElement.style.removeProperty(`--${css}`);
  }
  const { time, pop } = inks(theme);
  document.documentElement.style.setProperty('--time', time);
  document.documentElement.style.setProperty('--pop', pop);
  document.documentElement.style.setProperty('--sky', skyCss(theme));
  for (const [k, v] of [['--bar-bg', barBg(theme)], ['--card-gloss', CARD_GLOSS]]) {
    if (hasSky(theme)) document.documentElement.style.setProperty(k, v);
    else document.documentElement.style.removeProperty(k);
  }
  const motion = motionVars(theme);
  for (const k of ['sky-motion', 'sky-swirl', 'sky-size', 'sky-box', 'sky-top', 'sky-left']) {
    if (motion[k]) document.documentElement.style.setProperty(`--${k}`, motion[k]);
    else document.documentElement.style.removeProperty(`--${k}`);
  }
  // Background picture (theme.bgImage): its own style element, so the url resolves to app/icons/ from any page.
  const css = bgImageCss(theme, new URL('../icons/', import.meta.url).href);
  let style = document.getElementById('festival-bg');
  if (css && !style) { style = document.createElement('style'); style.id = 'festival-bg'; document.head.append(style); }
  if (style) style.textContent = css;
  // theme.bgVideo: a silent loop over the picture – never with reduced motion; the picture is its poster, so it shows
  // while loading, offline and when the phone refuses to autoplay (e.g. power saving).
  let video = document.getElementById('festival-bg-video');
  if (theme.bgVideo && theme.bgImage && document.body.dataset.festival && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const src = new URL(`../icons/${theme.bgVideo}`, import.meta.url).href;
    if (!video) {
      video = document.createElement('video');
      video.id = 'festival-bg-video'; video.className = 'festival-bg';
      for (const a of ['muted', 'loop', 'playsinline', 'autoplay']) video.setAttribute(a, '');
      video.setAttribute('aria-hidden', 'true'); video.muted = true;
      document.body.prepend(video);
    }
    if (video.src !== src) { video.poster = new URL(`../icons/${theme.bgImage}`, import.meta.url).href; video.src = src; }
    video.play?.().catch(() => {});
    document.body.classList.add('bg-video');
  } else {
    video?.remove();
    document.body.classList.remove('bg-video');
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.brand);
}

const dayMonth = new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'long' });
const parse = (iso) => new Date(`${iso}T12:00:00`);

export function dateRange({ start, end }) {
  const s = parse(start), e = parse(end);
  return s.getMonth() === e.getMonth()
    ? `${s.getDate()}.–${dayMonth.format(e)} ${e.getFullYear()}`
    : `${dayMonth.format(s)} – ${dayMonth.format(e)} ${e.getFullYear()}`;
}

export function daysUntil(iso, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((parse(iso) - today) / 864e5);
}

export function countdown(edition, now = new Date()) {
  const toStart = daysUntil(edition.start, now);
  const toEnd = daysUntil(edition.end, now);
  if (toStart > 1) return `${toStart} dage til`;
  if (toStart === 1) return 'I morgen';
  if (toEnd >= 0) return 'I gang nu';
  return 'Slut for i år';
}

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'style' && typeof v === 'string') node.setAttribute('style', v);
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) if (c != null && c !== false) node.append(c instanceof Node ? c : document.createTextNode(c));
  return node;
}

export function registerServiceWorker() {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // A new version takes over while the page is open: reload once, so the new texts and code show at once.
    // Not on the very first install (no controller yet) – then the page is already current.
    if (navigator.serviceWorker.controller) {
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloaded) return;
        reloaded = true;
        location.reload();
      });
    }
    navigator.serviceWorker.register(`${BASE}sw.js`, { scope: BASE, updateViaCache: 'none' }).catch(() => {});
  }
}
