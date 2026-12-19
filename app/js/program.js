// Program and day plan (spec 008), modelled on the owner's favourite old app: one section per day, a column per stage,
// list/timeline toggle, cards with Spotify link and + for the personal plan, and "Del plan" as a link with your
// initials (spec 005 rev. 1) – friends' plans opened from such links show as coloured initials on the cards.
// The plan is stored locally per festival and year (constitution IV). Knows no festival by name (constitution I).
import { el } from './core.js';
import { buildProgram, timeline, planKey, planText, spotifySearch, formatDate, clock, SLOT } from './schedule.js';
import { qrSvg } from './qr.js';
import { cleanInitials, encodePlan, decodePlan, planFromHash, addFriend, inkOn, meKey, friendsKey } from './plans.js';

const read = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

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

  const fKey = friendsKey(festival.id, lineup.year);
  let friends = read(fKey, {});
  const planCount = el('span', { class: 'plan-count' });
  const shareStatus = el('p', { class: 'small plan-share-status', role: 'status' });
  const friendList = el('div', { class: 'friend-list' });
  const initialsInput = el('input', {
    type: 'text', class: 'plan-initials', maxlength: '3', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
    placeholder: 'JL', 'aria-label': 'Dine initialer (1–3 tegn)', value: read(meKey, ''),
  });
  initialsInput.addEventListener('input', () => {
    initialsInput.value = cleanInitials(initialsInput.value);
    write(meKey, initialsInput.value);
    if (!qrBox.hidden) showQr(true, { quiet: true });
  });
  // QR code (spec 005 FR-006): drawn here from the plan link, no outside service – friends scan it with the camera.
  const qrImg = el('img', { class: 'plan-qr-code', alt: '', width: '200', height: '200' });
  const qrName = el('span', { class: 'plan-qr-initials' });
  const qrNote = el('span', { class: 'small' });
  const qrBox = el('div', { class: 'plan-qr', hidden: true }, qrImg, el('div', { class: 'plan-qr-side' }, qrName, qrNote));
  const qrBtn = el('button', { class: 'view-toggle', type: 'button', 'aria-expanded': 'false', onclick: () => {
    if (!qrBox.hidden) return showQr(false);
    showQr(true);
  } }, 'Vis QR-kode');
  const nfcBtn = 'NDEFReader' in globalThis
    ? el('button', { class: 'view-toggle', type: 'button', onclick: writeNfc }, 'Skriv NFC-tag')
    : null;
  const panel = el('div', { class: 'plan-share', hidden: true },
    el('div', { class: 'plan-share-row' },
      el('label', {}, 'Dine initialer ', initialsInput),
      el('button', { class: 'btn btn-small', type: 'button', onclick: share }, 'Del link'),
      qrBtn,
      nfcBtn),
    qrBox,
    el('p', { class: 'small muted' }, nfcBtn
      ? 'Linket – eller QR-koden – viser din plan med dine initialer hos den, der åbner det. »Skriv NFC-tag«: hold telefonen mod et tomt tag – alle telefoner åbner linket, når de holdes mod tagget.'
      : 'Linket – eller QR-koden – viser din plan med dine initialer hos den, der åbner det. NFC-tags kan skrives fra Chrome på Android; alle telefoner kan læse dem.'),
    shareStatus,
    friendList);
  const shareBtn = el('button', { class: 'btn btn-small', type: 'button', 'aria-expanded': 'false', onclick: () => {
    panel.hidden = !panel.hidden;
    shareBtn.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden && !initialsInput.value) initialsInput.focus();
  } }, 'Del plan');
  const planBar = el('div', { class: 'plan-bar' }, planCount, shareBtn);

  function updatePlanBar() {
    planCount.textContent = plan.size ? `📅 Min plan: ${count(plan.size)}` : '📅 Tryk på + for at lægge et navn i din plan';
    if (!qrBox.hidden) showQr(true, { quiet: true });
  }

  // Shows (or hides) the QR code for the current plan; it follows the plan and the initials while it is open.
  function showQr(on, { quiet = false } = {}) {
    const link = on ? planLink({ quiet }) : null;
    qrBox.hidden = !link;
    qrBtn.setAttribute('aria-expanded', String(Boolean(link)));
    qrBtn.textContent = link ? 'Skjul QR-kode' : 'Vis QR-kode';
    if (!link) return;
    const what = `${link.initials}s plan`;
    qrImg.src = `data:image/svg+xml,${encodeURIComponent(qrSvg(link.url, { label: what }))}`;
    qrImg.alt = `QR-kode til ${what}`;
    qrName.textContent = link.initials;
    qrNote.textContent = `Scan med kameraet for at se ${what} (${count(plan.size)}).`;
    if (!quiet) status('');
  }

  const status = (text) => {
    shareStatus.textContent = text;
  };

  function planLink({ quiet = false } = {}) {
    const initials = cleanInitials(initialsInput.value);
    if (!initials) {
      if (!quiet) {
        status('Skriv dine initialer først – de vises hos dem, du deler med.');
        initialsInput.focus();
      }
      return null;
    }
    if (!plan.size) {
      if (!quiet) status('Din plan er tom – tryk + på de navne, du vil se.');
      return null;
    }
    const byPerf = new Map(lineup.performances.map((p) => [p.id, p.artistId]));
    const artistIds = [...plan].map((id) => byPerf.get(id)).filter(Boolean);
    const data = encodePlan({ initials, festivalId: festival.id, year: lineup.year, artistIds });
    return { initials, url: `${location.origin}${location.pathname}#plan=${data}` };
  }

  async function share() {
    const link = planLink();
    if (!link) return;
    const title = `${link.initials}s plan – ${festival.name} ${lineup.year}`;
    const text = planText(program, plan, title);
    try {
      if (navigator.share) {
        await navigator.share({ title, text: `${text}\nÅbn planen i appen:`, url: link.url });
        status('Delt.');
        return;
      }
      await navigator.clipboard.writeText(link.url);
      status('Linket er kopieret.');
    } catch (err) {
      if (err?.name !== 'AbortError') status(`Kunne ikke dele – kopiér linket: ${link.url}`);
    }
  }

  async function writeNfc() {
    const link = planLink();
    if (!link) return;
    try {
      status('Hold telefonen mod NFC-tagget …');
      await new globalThis.NDEFReader().write({ records: [{ recordType: 'url', data: link.url }] });
      status('✓ Planen er skrevet på tagget. Telefoner, der holdes mod det, åbner din plan.');
    } catch (err) {
      status(err?.name === 'NotAllowedError' ? 'NFC er ikke tilladt – slå NFC til og giv siden lov.' : `Kunne ikke skrive tagget (${err?.message ?? err}).`);
    }
  }

  // Friends' plans: coloured initials on every card they have in their plan (spec 005 FR-014).
  function paintFriends() {
    const byArtist = new Map();
    for (const [initials, f] of Object.entries(friends)) {
      for (const id of f.artistIds) byArtist.set(id, [...(byArtist.get(id) ?? []), [initials, f.color]]);
    }
    for (const node of root.querySelectorAll('.band[data-artist]')) {
      const box = node.querySelector('.band-friends');
      const list = byArtist.get(node.dataset.artist) ?? [];
      box.replaceChildren(...list.map(([initials, color]) => el('span', {
        class: 'friend-tag', style: `background:${color};color:${inkOn(color)}`, title: `${initials} har den i sin plan`,
      }, initials)));
      box.hidden = !list.length;
    }
    const names = Object.entries(friends);
    friendList.replaceChildren(...(names.length
      ? [el('span', { class: 'small' }, 'Venners planer: '), ...names.map(([initials, f]) => el('span', { class: 'friend-chip' },
        el('span', { class: 'friend-tag', style: `background:${f.color};color:${inkOn(f.color)}` }, initials),
        ` ${count(f.artistIds.length)} `,
        el('button', { class: 'friend-remove', type: 'button', 'aria-label': `Fjern ${initials}s plan`, onclick: () => {
          const { [initials]: _, ...rest } = friends;
          friends = rest;
          write(fKey, friends);
          paintFriends();
        } }, '×')))]
      : [el('span', { class: 'small muted' }, 'Når du åbner en vens plan-link, vises vennens initialer her og i programmet.')]));
  }

  // Arriving from a plan link: keep the friend's plan here (replaces an older one from the same initials).
  function importFromLink() {
    const data = planFromHash(location.hash);
    if (!data) return;
    history.replaceState(null, '', location.pathname + location.search);
    const p = decodePlan(data, { festivalId: festival.id, year: lineup.year, lineup });
    panel.hidden = false;
    shareBtn.setAttribute('aria-expanded', 'true');
    if (!p) {
      status('Plan-linket kunne ikke læses – det hører måske til en anden festival eller et andet år.');
      return;
    }
    friends = addFriend(friends, p, new Date().toISOString().slice(0, 10));
    write(fKey, friends);
    status(`✓ ${p.initials}s plan (${count(p.artistIds.length)}) vises nu med ${p.initials} i programmet.`);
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
    // Only the + button adds to the plan (owner's wish): a tap on the card or the name never does.
    const node = el('div', { class: 'band', 'data-id': item.id, 'data-artist': item.artistId, id: item.id, style },
    el('div', { class: 'band-main' },
      item.start ? el('span', { class: 'band-time' }, item.start) : null,
      el('a', { class: 'band-name', href: item.url, target: '_blank', rel: 'noopener' }, item.name),
      el('span', { class: 'band-friends', hidden: true }),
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
    panel,
    ...program.days.map(daySection),
    program.undated.length
      ? el('section', { class: 'day', 'aria-label': 'Dag annonceres senere' },
        el('header', { class: 'day-header' },
          el('h2', { class: 'day-name' }, 'Dag annonceres senere'),
          el('span', { class: 'day-count' }, count(program.undated.length))),
        el('div', { class: 'band-list' }, program.undated.map((i) => card(i, { showStage: true }))))
      : '');
  importFromLink();
  paintFriends();
  return root;
}
