// Program and day plan (spec 008), modelled on the owner's favourite old app: one section per day, a column per stage,
// list/timeline toggle, cards with Spotify link and 📅 for the personal plan, and "Del plan" as text.
// The plan is stored locally per festival and year (constitution IV). Knows no festival by name (constitution I).
import { el } from './core.js';
import { buildProgram, timeline, planKey, planText, spotifySearch, formatDate, clock, SLOT } from './schedule.js';

function loadPlan(key) {
  try {
    return new Set(JSON.parse(localStorage.getItem(key) ?? '[]'));
  } catch {
    return new Set();
  }
}

function savePlan(key, plan) {
  try {
    localStorage.setItem(key, JSON.stringify([...plan]));
  } catch {
    /* private mode – the plan lives for this visit only */
  }
}

const count = (n) => (n === 1 ? '1 navn' : `${n} navne`);

// likes (optional): { has(artistId), toggle(artistId) } – the ♥ that feeds the AI recommender (spec 006).
export function renderProgram({ festival, lineup, likes = null }) {
  const program = buildProgram(lineup);
  const key = planKey(festival.id, lineup.year);
  const plan = loadPlan(key);
  const mode = new Map(); // day key → 'list' | 'timeline'
  const root = el('div', { class: 'program' });

  const planCount = el('span', { class: 'plan-count' });
  const shareStatus = el('span', { class: 'small muted', role: 'status' });
  const shareBtn = el('button', { class: 'btn btn-small', type: 'button', onclick: share }, 'Del plan');
  const planBar = el('div', { class: 'plan-bar' }, planCount, shareBtn, shareStatus);

  function updatePlanBar() {
    planCount.textContent = plan.size ? `📅 Min plan: ${count(plan.size)}` : '📅 Tryk på et navn for at lægge det i din plan';
    shareBtn.hidden = plan.size === 0;
  }

  async function share() {
    const title = `Min plan – ${festival.name} ${lineup.year}`;
    const text = planText(program, plan, title);
    try {
      if (navigator.share) {
        await navigator.share({ title, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      shareStatus.textContent = 'Kopieret';
    } catch (err) {
      if (err?.name !== 'AbortError') shareStatus.textContent = 'Kunne ikke dele planen';
    }
    setTimeout(() => (shareStatus.textContent = ''), 2500);
  }

  function toggle(item) {
    if (plan.has(item.id)) plan.delete(item.id);
    else plan.add(item.id);
    savePlan(key, plan);
    for (const node of root.querySelectorAll(`[data-id="${CSS.escape(item.id)}"]`)) setPlanned(node, plan.has(item.id), item);
    updatePlanBar();
  }

  function setPlanned(card, on, item) {
    card.classList.toggle('planned', on);
    const btn = card.querySelector('.band-plan');
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', `${on ? 'Fjern' : 'Læg'} ${item.name} ${on ? 'fra' : 'i'} min plan`);
    btn.textContent = on ? '📅' : '+';
  }

  function card(item, { showStage = false, style } = {}) {
    const node = el('div', {
      class: 'band', 'data-id': item.id, 'data-artist': item.artistId, id: item.id, style,
      onclick: (e) => {
        if (!e.target.closest('a, button')) toggle(item);
      },
    },
    el('div', { class: 'band-main' },
      item.start ? el('span', { class: 'band-time' }, item.start) : null,
      el('a', { class: 'band-name', href: item.url, target: '_blank', rel: 'noopener' }, item.name),
      showStage && item.stage ? el('span', { class: 'band-stage' }, item.stage.name) : null),
    el('div', { class: 'band-actions' },
      likes ? el('button', { class: 'band-like', type: 'button', onclick: () => like(item) }) : null,
      el('a', { class: 'band-spotify', href: spotifySearch(item.name), target: '_blank', rel: 'noopener', 'aria-label': `Søg efter ${item.name} på Spotify`, title: 'Spotify' }, '♫'),
      el('button', { class: 'band-plan', type: 'button', onclick: () => toggle(item) })));
    setPlanned(node, plan.has(item.id), item);
    if (likes) setLiked(node, likes.has(item.artistId), item);
    return node;
  }

  function setLiked(card, on, item) {
    card.classList.toggle('liked', on);
    const btn = card.querySelector('.band-like');
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', `${on ? 'Fjern' : 'Marker'} ${item.name} ${on ? 'fra' : 'som'} kan lide`);
    btn.textContent = on ? '♥' : '♡';
  }

  function like(item) {
    const on = likes.toggle(item.artistId);
    for (const node of root.querySelectorAll(`[data-artist="${CSS.escape(item.artistId)}"]`)) setLiked(node, on, item);
  }

  function listView(day) {
    return [
      el('p', { class: 'sort-note' }, day.sortedByTime ? '↓ Efter spilletid' : '↓ Alfabetisk – spilletider kommer senere'),
      el('div', { class: 'stage-grid' },
        day.stages.map(({ stage, items }) => el('div', { class: 'stage-col' },
          el('h3', { class: `stage-name${stage.order === 1 ? ' main' : ''}` }, stage.name),
          items.map((i) => card(i))))),
      day.unstaged.length
        ? [el('h3', { class: 'stage-name tba' }, 'Scene annonceres senere'), el('div', { class: 'band-list' }, day.unstaged.map((i) => card(i)))]
        : null,
    ];
  }

  function timelineView(day) {
    const t = timeline(day);
    const grid = el('div', {
      class: 'timeline',
      style: `grid-template-columns:3.25rem repeat(${t.stages.length},minmax(8.5rem,1fr));grid-template-rows:auto .75rem repeat(${t.rows},var(--slot-h))`,
    },
    el('div', { class: 'tl-corner', style: 'grid-column:1;grid-row:1' }),
    t.stages.map((s, n) => el('div', { class: `tl-stage${s.order === 1 ? ' main' : ''}`, style: `grid-column:${n + 2};grid-row:1` }, s.name)),
    t.hours.map((h) => [
      el('div', { class: 'tl-hour', style: `grid-column:1;grid-row:${(h - t.start) / SLOT + 3}` }, clock(h)),
      el('div', { class: 'tl-line', style: `grid-column:2/-1;grid-row:${(h - t.start) / SLOT + 3}` }),
    ]),
    t.items.map((i) => card(i, { style: `grid-column:${i.column + 2};grid-row:${i.row + 3}/span ${i.span}` })));
    const untimed = day.items.filter((i) => !i.start || !i.stage);
    return [
      el('div', { class: 'timeline-wrap' }, grid),
      untimed.length ? [el('h3', { class: 'stage-name tba' }, 'Uden spilletid'), el('div', { class: 'band-list' }, untimed.map((i) => card(i, { showStage: true })))] : null,
    ];
  }

  function daySection(day) {
    const body = el('div', { class: 'day-body' });
    const canTimeline = day.timed >= 2;
    const toggleBtn = canTimeline
      ? el('button', { class: 'view-toggle', type: 'button', onclick: () => {
        mode.set(day.key, mode.get(day.key) === 'timeline' ? 'list' : 'timeline');
        draw();
      } })
      : null;
    function draw() {
      const tl = mode.get(day.key) === 'timeline';
      if (toggleBtn) toggleBtn.textContent = tl ? 'Liste' : 'Tidslinje';
      body.replaceChildren(...[tl ? timelineView(day) : listView(day)].flat(3).filter(Boolean));
    }
    draw();
    return el('section', { class: 'day', 'aria-label': day.label },
      el('header', { class: 'day-header' },
        el('h2', { class: 'day-name' }, day.label),
        day.date ? el('span', { class: 'day-date' }, formatDate(day.date)) : null,
        el('span', { class: 'day-count' }, count(day.items.length)),
        toggleBtn),
      body);
  }

  updatePlanBar();
  root.append(
    planBar,
    ...program.days.map(daySection),
    program.undated.length
      ? el('section', { class: 'day', 'aria-label': 'Dag annonceres senere' },
        el('header', { class: 'day-header' },
          el('h2', { class: 'day-name' }, 'Dag annonceres senere'),
          el('span', { class: 'day-count' }, count(program.undated.length))),
        el('div', { class: 'band-list' }, program.undated.map((i) => card(i, { showStage: true }))))
      : '');
  return root;
}
