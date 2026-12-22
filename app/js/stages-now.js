// »Nu på scenerne« (spec 014): for every stage, who is on now and who is next within three hours – right after the
// countdown to your own next performance. Hidden when nothing is on. Ticks every 30 s, only while the page is shown.
// Knows no festival by name (constitution I).
import { el } from './core.js';
import { stagesNow, countdownText, clock, minutes } from './schedule.js';

// getSlots(): all timed performances (allSlots); isPlanned(id): whether a performance is in your plan.
export function stagesBoard({ getSlots, isPlanned, timeZone, now = () => Date.now() }) {
  const hhmm = new Intl.DateTimeFormat('da-DK', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone });
  const grid = el('div', { class: 'sn-grid' });
  const time = el('span', { class: 'sn-time' });
  const node = el('section', { class: 'stages-now', 'aria-label': 'Nu på scenerne', hidden: true },
    el('h2', { class: 'sn-title' }, 'Nu på scenerne ', time), grid);
  let timer = null;

  const who = (s) => el('strong', { class: isPlanned(s.item.id) ? 'sn-name planned' : 'sn-name' }, s.item.name,
    isPlanned(s.item.id) ? el('span', { class: 'sn-mine' }, ' · I din plan') : null);

  function refresh() {
    const t = now();
    const board = stagesNow(getSlots(), t);
    node.hidden = !board.length;
    if (!board.length) return;
    time.textContent = `kl. ${hhmm.format(new Date(t)).replace('.', ':')}`;
    grid.replaceChildren(...board.map((e) => el('article', { class: 'sn-stage' },
      el('h3', { class: 'sn-stage-name' }, e.stage?.name ?? 'Scene ikke oplyst'),
      ...e.live.map((s) => el('p', { class: 'sn-line' }, el('span', { class: 'sn-label' }, 'Nu '), who(s),
        el('span', { class: 'sn-meta' }, ` til kl. ${clock(minutes(s.item.start) + s.item.duration)}`))),
      ...e.next.map((s) => el('p', { class: 'sn-line sn-next' }, el('span', { class: 'sn-label' }, 'Så '), who(s),
        el('span', { class: 'sn-meta' }, ` kl. ${s.item.start} · `), el('span', { class: 'sn-in' }, countdownText(s.start - t)))))));
  }

  function tick() {
    clearTimeout(timer);
    refresh();
    timer = setTimeout(tick, 30000);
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
    refresh,
  };
}
