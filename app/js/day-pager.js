// Days as pages you swipe between (spec 021) – an experiment, switched on per festival with `dayPager` in config.
// The swipe is the browser's own horizontal scrolling with scroll-snap (smooth on iPhone/iPad, no gesture code); a bar
// of day tabs stays at the top. The track takes the height of the day you are on, so a short day leaves no gap.
import { el } from './core.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// pages: elements with data-tab (the tab's text). start: the page to open on.
export function dayPager(pages, { start = 0, label = 'Dage', onChange = () => {} } = {}) {
  const track = el('div', { class: 'pager-track' }, pages);
  const tabs = pages.map((p, i) => {
    const b = el('button', { class: 'pager-tab', type: 'button' }, p.dataset.tab ?? String(i + 1));
    b.addEventListener('click', () => go(i));
    return b;
  });
  const bar = el('nav', { class: 'pager-tabs', 'aria-label': label }, tabs);
  const node = el('div', { class: 'day-pager' }, bar, track);
  let cur = -1;

  function fit() {
    if (cur >= 0) track.style.height = `${pages[cur].offsetHeight}px`;
  }

  function mark(i) {
    if (i === cur || !pages[i]) return;
    const first = cur === -1;
    cur = i;
    onChange(i);
    tabs.forEach((t, k) => t.setAttribute('aria-current', k === i ? 'true' : 'false'));
    // Only the day on screen is reachable by keyboard and screen readers.
    pages.forEach((p, k) => { p.inert = k !== i; });
    const t = tabs[i];
    bar.scrollTo({ left: t.offsetLeft - (bar.clientWidth - t.offsetWidth) / 2, behavior: first || reduced() ? 'auto' : 'smooth' });
    fit();
    // Far down a long day? Bring the top of the new day up under the tabs.
    if (!first) {
      const top = track.getBoundingClientRect().top - bar.offsetHeight - (parseFloat(getComputedStyle(node).getPropertyValue('--pager-top')) || 0);
      if (top < 0) window.scrollBy({ top, behavior: 'auto' });
    }
  }

  let target = null; // while a tab tap scrolls there, the pages passed on the way do not count
  let release = 0;
  function go(i, smooth = true) {
    target = i;
    clearTimeout(release);
    release = setTimeout(() => { target = null; }, 900);
    track.scrollTo({ left: pages[i].offsetLeft, behavior: smooth && !reduced() ? 'smooth' : 'auto' });
    mark(i);
  }

  let ticking = false;
  track.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      if (!track.clientWidth) return;
      const i = Math.round(track.scrollLeft / track.clientWidth);
      if (target != null) { if (i === target) target = null; return; }
      mark(i);
    });
  }, { passive: true });

  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(fit);
    pages.forEach((p) => ro.observe(p));
  }

  // Open on the start page once the pager is on screen (it is built before it is attached).
  const open = () => (track.clientWidth ? go(Math.min(start, pages.length - 1), false) : requestAnimationFrame(open));
  requestAnimationFrame(open);
  return node;
}
