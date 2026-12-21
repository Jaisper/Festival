// The countdown bar in »Min plan« (spec 013): what in the plan is on now, and who is next – stage, time and a
// countdown. Ticks every 30 s (every second in the last minute) and only while it is shown; screen readers hear one
// sentence, and only when »next« changes. Knows no festival by name (constitution I).
import { el } from './core.js';
import { upNext, countdownText, formatDate, clock, minutes } from './schedule.js';

const at = (slot) => `${slot.item.stage ? `${slot.item.stage.name} ` : ''}kl. ${slot.item.start}`;
const names = (slots) => slots.map((s) => [el('strong', {}, s.item.name), ` · ${at(s)}`]);
const join = (parts) => parts.flatMap((p, n) => (n ? [el('span', { class: 'cd-sep' }, ' / '), el('span', {}, p)] : [el('span', {}, p)]));

// getSlots(): the plan's timed performances now (planSlots) – read on every tick, so changes to the plan show at once.
export function countdownBar({ getSlots, timeZone, edition, now = () => Date.now() }) {
  const live = el('p', { class: 'cd-line cd-live' });
  const next = el('p', { class: 'cd-line cd-next' });
  const spoken = el('p', { class: 'sr-only', 'aria-live': 'polite' });
  const node = el('div', { class: 'countdown', role: 'status', 'aria-label': 'Nedtælling til din næste koncert' }, live, next, spoken);
  let timer = null;
  let lastKey = null;

  function render() {
    const t = now();
    const u = upNext(getSlots(), t, { timeZone, edition });
    live.hidden = !u.live.length;
    if (u.live.length) {
      live.replaceChildren(el('span', { class: 'cd-label' }, 'Nu '),
        ...join(u.live.map((s) => [el('strong', {}, s.item.name), ` · ${s.item.stage?.name ?? ''} – slutter kl. ${clock(minutes(s.item.start) + s.item.duration)}`])));
    }
    let say;
    if (u.state === 'no-times') {
      const days = u.festivalStart && u.festivalStart > t ? countdownText(u.festivalStart - t) : null;
      next.replaceChildren(
        'Spilletiderne for din plan er ikke ude endnu', days ? ` – festivalen starter ${days}` : '', '.');
      say = next.textContent;
    } else if (u.state === 'done') {
      next.replaceChildren('Din plan er slut – tak for i år.');
      say = next.textContent;
    } else if (u.next.length) {
      const ms = u.at - t;
      const first = u.next[0];
      // More than 12 hours away: say which day.
      const when = ms > 12 * 3600000 ? `${first.day.label.toLowerCase()} ${first.day.date ? formatDate(first.day.date) : ''} ` : '';
      next.replaceChildren(el('span', { class: 'cd-label' }, 'Næste '), ...join(names(u.next)),
        when ? ` (${when.trim()})` : '', ' ', el('span', { class: 'cd-time' }, countdownText(ms)));
      say = `Næste: ${u.next.map((s) => `${s.item.name}, ${at(s)}`).join(' og ')}`;
    } else {
      next.replaceChildren(u.live.length ? 'Ikke flere koncerter med tid i din plan efter denne.' : 'Ikke flere koncerter med tid i din plan lige nu.');
      say = next.textContent;
    }
    // Speak only when what is next changes, not every minute.
    const key = `${u.state}:${u.next.map((s) => s.item.id).join(',')}`;
    if (key !== lastKey) {
      spoken.textContent = say;
      lastKey = key;
    }
    return u.state === 'upcoming' || u.state === 'live' ? u.at : null;
  }

  function tick() {
    clearTimeout(timer);
    const nextAt = render();
    const left = nextAt ? nextAt - now() : Infinity;
    timer = setTimeout(tick, left < 61000 ? 1000 : 30000);
  }
  const onVisible = () => (document.hidden ? clearTimeout(timer) : tick());

  return {
    node,
    start() {
      document.addEventListener('visibilitychange', onVisible);
      tick();
    },
    stop() {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    },
    refresh: render,
  };
}
