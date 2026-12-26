// Days as pages you swipe between (spec 021) – an experiment, switched on per festival with `dayPager` in config.
// The swipe is the browser's own horizontal scrolling with scroll-snap (smooth on iPhone/iPad, no gesture code); a bar
// of day tabs stays at the top. The track takes the height of the day you are on, so a short day leaves no gap.
import { el } from './core.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// pages: elements with data-tab (the tab's text) and data-key (the day: ISO date or 'senere'). start: the page to open
// on; all: open on »Alle« (every day under each other). onChange({ all, mine, key }) tells the caller what is on screen,
// so it can keep the programme and »Min plan« on the same choice; node.pager.select({ all, mine, key }) moves there.
// pick (FR-010, for tickets to days of your own choice): { keys: [day keys], onPick(keys) } adds the tab »Mine dage« –
// the chosen days under each other; mine: open on it.
export function dayPager(pages, { start = 0, all: startAll = false, mine: startMine = false, pick = null, label = 'Dage', onChange = () => {} } = {}) {
  const track = el('div', { class: 'pager-track' }, pages);
  const tabs = pages.map((p, i) => {
    const b = el('button', { class: 'pager-tab', type: 'button' }, p.dataset.tab ?? String(i + 1));
    b.addEventListener('click', () => {
      if (all) { closePick(); showAll(false); go(i, false); } else go(i);
    });
    return b;
  });
  const allTab = el('button', { class: 'pager-tab pager-all', type: 'button', 'aria-current': 'false' }, 'Alle');
  allTab.addEventListener('click', () => { closePick(); showAll(true); });
  const keyOf = (i) => pages[i]?.dataset.key ?? String(i);

  // »Mine dage«: the days you have tickets for. The first tap (nothing chosen yet), or a tap on the tab while it is
  // showing, opens a row of the days to tick. Every tick shows at once: the ticked days under each other (none ticked
  // → »Alle«), the tab's text follows, and the choice is kept. »Færdig« folds the row away.
  const picked = new Set((pick?.keys ?? []).filter((k) => pages.some((_, i) => keyOf(i) === k)));
  const mineTab = pick ? el('button', { class: 'pager-tab pager-all pager-mine', type: 'button', 'aria-current': 'false', 'aria-expanded': 'false' }) : null;
  const chips = pick ? pages.map((p, i) => {
    const b = el('button', { class: 'pager-tab pager-chip', type: 'button', 'aria-pressed': String(picked.has(keyOf(i))) }, p.dataset.tab ?? String(i + 1));
    b.addEventListener('click', () => {
      const k = keyOf(i);
      if (picked.has(k)) picked.delete(k); else picked.add(k);
      commit();
    });
    return b;
  }) : [];
  const done = el('button', { class: 'btn pager-done', type: 'button' }, 'Færdig');
  const picker = pick ? el('div', { class: 'pager-pick', role: 'group', 'aria-label': 'Vælg dine dage', hidden: true },
    el('span', { class: 'small pager-pick-label' }, 'Dine dage:'), chips, done) : null;
  const mineLabel = () => {
    const names = pages.filter((_, i) => picked.has(keyOf(i))).map((p) => p.dataset.tab?.split(' ')[0]);
    return names.length ? `Mine dage: ${names.join(' + ')}` : 'Mine dage';
  };
  function openPick(on) {
    if (!picker) return;
    picker.hidden = !on;
    mineTab.setAttribute('aria-expanded', String(on));
    if (on) {
      if (picked.size && !mine) showAll(true, true);
      (chips.find((c) => c.getAttribute('aria-pressed') === 'true') ?? chips[0])?.focus?.();
    }
  }
  // A tick changed: keep it (the other view follows through setPicked) and show it.
  function commit() {
    const keys = [...picked].sort();
    pick.onPick?.(keys);
    setPicked(keys);
    showAll(true, picked.size > 0);
  }
  function closePick() { if (picker && !picker.hidden) openPick(false); }
  if (pick) {
    mineTab.textContent = mineLabel();
    mineTab.addEventListener('click', () => {
      if (!picker.hidden) { openPick(false); return; }
      if (!picked.size || mine) { openPick(true); return; }
      showAll(true, true);
    });
    done.addEventListener('click', () => openPick(false));
  }

  const bar = el('nav', { class: 'pager-tabs', 'aria-label': label }, allTab, mineTab, tabs);
  const node = el('div', { class: 'day-pager' }, bar, picker, track);
  let cur = -1;
  let all = false;
  let mine = false; // the stacked view shows only the chosen days
  const tell = () => onChange({ all: all && !mine, mine: all && mine, key: all ? null : keyOf(cur) });

  // »Alle«: every day under each other – the whole programme at once (e.g. to go through it for the AI picks).
  // »Mine dage« (onlyMine): the same, but only the days you chose.
  function showAll(on, onlyMine = false) {
    all = on;
    mine = on && onlyMine;
    if (on) tell();
    node.classList.toggle('all', on);
    allTab.setAttribute('aria-current', String(on && !mine));
    mineTab?.setAttribute('aria-current', String(mine));
    pages.forEach((p, k) => p.classList.toggle('pager-skip', mine && !picked.has(keyOf(k))));
    if (on) {
      tabs.forEach((t) => t.setAttribute('aria-current', 'false'));
      pages.forEach((p) => { p.inert = p.classList.contains('pager-skip'); });
      fit();
      bar.scrollTo({ left: 0 });
    } else {
      const i = cur < 0 ? Math.min(start, pages.length - 1) : cur;
      cur = -1; // mark() again, so tabs, inert and height are set
      go(i, false);
    }
  }
  const leftOf = (i) => pages[i].offsetLeft - pages[0].offsetLeft; // the page's place in the track

  // The track is as tall as its tallest page, so the day you are on is never cut: the other days are trimmed to its
  // height instead (still visible while you swipe), and the page ends right after the day on screen.
  function fit() {
    pages.forEach((p) => { if (p !== pages[cur]) p.classList.add('pager-off'); });
    if (all || cur < 0) {
      pages.forEach((p) => { p.classList.remove('pager-off'); p.style.maxHeight = ''; });
      return;
    }
    const here = pages[cur];
    here.classList.remove('pager-off');
    here.style.maxHeight = '';
    const h = `${here.offsetHeight}px`;
    pages.forEach((p) => { if (p !== here) p.style.maxHeight = h; });
  }

  function mark(i) {
    if (i === cur || !pages[i]) return;
    const first = cur === -1;
    cur = i;
    tell();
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
    // Already there (e.g. opening on the first day): no scroll event will come, so there is nothing to wait for.
    target = Math.abs(track.scrollLeft - leftOf(i)) > 1 ? i : null;
    clearTimeout(release);
    release = setTimeout(() => { target = null; }, 1200); // never wait for longer than a tap's scroll can take
    track.scrollTo({ left: leftOf(i), behavior: smooth && !reduced() ? 'smooth' : 'auto' });
    mark(i);
  }
  // A finger on the days always wins over a tab tap still on its way.
  for (const ev of ['touchstart', 'pointerdown', 'wheel']) track.addEventListener(ev, () => { target = null; }, { passive: true });

  // Nothing changes while a finger is still swiping (a height change mid-swipe makes Safari stop between two days):
  // when the scrolling has settled, snap exactly onto the nearest day and only then update tabs and height.
  let settle = 0;
  function settled() {
    const w = track.clientWidth;
    if (!w || all) return;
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

  // The page for a day key: that day, else the next one after it (keys sort by date, 'senere' last), else the last.
  const indexOf = (key) => {
    if (key == null) return Math.min(start, pages.length - 1);
    const i = pages.findIndex((p, k) => keyOf(k) >= key);
    return i < 0 ? pages.length - 1 : i;
  };

  // Show a choice; waits until the pager is on screen (built before it is attached, or in a hidden view). Always
  // places the track again: Safari forgets the horizontal scroll of a view that was hidden.
  let want = { all: startAll, mine: startMine, key: null, first: true };
  let waiting = false;
  function apply() {
    waiting = false;
    if (!track.clientWidth) { waiting = true; requestAnimationFrame(apply); return; }
    const { all: a, mine: m, key, first } = want;
    const i = first ? Math.min(start, pages.length - 1) : indexOf(key);
    if (m && picked.size) { cur = i; showAll(true, true); return; }
    if (a) { cur = i; showAll(true); return; }
    if (all) {
      all = false; mine = false; node.classList.remove('all');
      allTab.setAttribute('aria-current', 'false'); mineTab?.setAttribute('aria-current', 'false');
      pages.forEach((p) => p.classList.remove('pager-skip'));
    }
    cur = -1; // mark() again, so tabs, inert and height are set
    go(i, false);
  }
  function select(choice) {
    want = { all: !!choice?.all, mine: !!choice?.mine, key: choice?.key ?? null };
    if (!waiting) apply();
  }
  // The other view (programme / »Min plan«) chose days: the same days here.
  function setPicked(keys) {
    if (!pick) return;
    picked.clear(); keys.forEach((k) => picked.add(k));
    chips.forEach((c, i) => c.setAttribute('aria-pressed', String(picked.has(keyOf(i)))));
    mineTab.textContent = mineLabel();
    if (mine) showAll(true, picked.size > 0);
  }
  node.pager = { select, setPicked };
  requestAnimationFrame(apply);
  waiting = true;
  return node;
}
