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
  const leftOf = (i) => pages[i].offsetLeft - pages[0].offsetLeft; // the page's place in the track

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
  function go(i, smooth = true) {
    target = i;
    track.scrollTo({ left: leftOf(i), behavior: smooth && !reduced() ? 'smooth' : 'auto' });
    mark(i);
  }

  // Nothing changes while a finger is still swiping (a height change mid-swipe makes Safari stop between two days):
  // when the scrolling has settled, snap exactly onto the nearest day and only then update tabs and height.
  let settle = 0;
  function settled() {
    const w = track.clientWidth;
    if (!w) return;
    const i = Math.max(0, Math.min(pages.length - 1, Math.round(track.scrollLeft / w)));
    if (target != null && i !== target) return; // a tab tap is still on its way
    target = null;
    if (Math.abs(track.scrollLeft - leftOf(i)) > 1) track.scrollTo({ left: leftOf(i), behavior: 'auto' });
    mark(i);
  }
  track.addEventListener('scroll', () => {
    clearTimeout(settle);
    settle = setTimeout(settled, 140); // fallback where »scrollend« is missing (older Safari)
  }, { passive: true });
  track.addEventListener('scrollend', () => { clearTimeout(settle); settled(); });

  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(fit);
    pages.forEach((p) => ro.observe(p));
  }

  // Open on the start page once the pager is on screen (it is built before it is attached).
  const open = () => (track.clientWidth ? go(Math.min(start, pages.length - 1), false) : requestAnimationFrame(open));
  requestAnimationFrame(open);
  return node;
}
