// Program and day plan (spec 008), modelled on the owner's favourite old app: one section per day, a column per stage,
// list/timeline toggle, cards with Spotify link and + for the personal plan, and "Del plan" as a link with your
// initials (spec 005 rev. 1) – friends' plans opened from such links show as coloured initials on the cards.
// The plan is stored locally per festival and year (constitution IV). Knows no festival by name (constitution I).
import { el, BASE } from './core.js';
import { dayPager } from './day-pager.js';
import { todayIndex, tabLabel, buildProgram, timeline, planKey, planText, spotifySearch, formatDate, clock, SLOT, UNCONFIRMED, myPlan, planSlots, allSlots, overlaps, endClock } from './schedule.js';
import { countdownBar } from './countdown.js';
import { stagesBoard } from './stages-now.js';
import { qrSvg } from './qr.js';
import { cleanInitials, encodePlan, decodePlan, planFromHash, addFriend, inkOn, meKey, friendsKey, planFile, planFileName, readPlanText } from './plans.js';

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
// timeZone: the festival's local clock (site.json), for »Min plan« and its countdown (spec 013).
export function renderProgram({ festival, lineup, likes = null, timeZone = 'Europe/Copenhagen' }) {
  const program = buildProgram(lineup);
  const key = planKey(festival.id, lineup.year);
  const plan = loadPlan(key);
  const mode = new Map(); // day key → 'list' | 'timeline'
  const root = el('div', { class: 'program' });
  // Days as swipeable pages (spec 021) – an experiment, on per festival (`dayPager` in config).
  const paged = festival.dayPager === true;
  // One choice for both views – a day (its key) or »Alle« – so »Vis min plan« / »Vis program« keep the day you
  // are on. »Alle« is remembered on this phone; the day starts from today each visit.
  const choiceKey = `daypager:${festival.id}`;
  const stored = read(choiceKey, null);
  const choice = { all: stored === 'alle', mine: stored === 'mine', key: null };
  // »Mine dage« (spec 021 FR-010, `dayPick` in config): the days of a ticket for days of your own choice, kept on this phone.
  const pickKey = `daypick:${festival.id}:${lineup.year}`;
  const pick = festival.dayPick === true ? {
    keys: read(pickKey, []),
    onPick: (keys) => { write(pickKey, keys); Object.values(pagers).forEach((pg) => pg?.setPicked(keys)); },
  } : null;
  const pagers = { full: null, mine: null };
  const atOrAfter = (sections, key) => { const i = sections.findIndex((s) => s.dataset.key >= key); return i < 0 ? sections.length - 1 : i; };
  const pagesOf = (sections, dates, name, label) => {
    if (!(paged && sections.length > 1)) { pagers[name] = null; return sections; }
    const node = dayPager(sections, {
      label,
      start: choice.key == null ? todayIndex(dates, timeZone) : atOrAfter(sections, choice.key),
      all: choice.all,
      mine: choice.mine,
      pick,
      onChange: (c) => {
        if (c.all !== choice.all || !!c.mine !== choice.mine) write(choiceKey, c.mine ? 'mine' : c.all ? 'alle' : 'dag');
        choice.all = c.all; choice.mine = !!c.mine;
        if (c.key != null) choice.key = c.key;
      },
    });
    pagers[name] = node.pager;
    return [node];
  };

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
      el('button', { class: 'view-toggle', type: 'button', onclick: shareFile }, 'Del som fil'),
      nfcBtn),
    qrBox,
    el('p', { class: 'small muted' }, nfcBtn
      ? 'Del via link, QR-kode, fil eller NFC-tag – modtageren ser din plan med dine initialer, og venners planer vises her.'
      : 'Del via link, QR-kode eller fil – modtageren ser din plan med dine initialer, og venners planer vises her.'),
    shareStatus);
  const shareBtn = el('button', { class: 'btn btn-small', type: 'button', 'aria-expanded': 'false', onclick: () => {
    panel.hidden = !panel.hidden;
    shareBtn.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden && !initialsInput.value) initialsInput.focus();
  } }, 'Del plan');
  // Import a friend's plan file (spec 005 rev. 2): our JSON, or any text with a plan link in it.
  const fileInput = el('input', { type: 'file', accept: '.json,application/json,text/plain', hidden: true, onchange: importFile });
  const importBtn = el('button', { class: 'btn btn-small btn-ghost', type: 'button', onclick: () => fileInput.click() }, 'Importér');
  // »Min plan« (spec 013): only the plan's performances, with a countdown to the next one at the top.
  const PLAN_HASH = '#min-plan';
  const fullView = el('div', { class: 'program-full' });
  const planView = el('div', { class: 'program-mine', hidden: true });
  const countdown = countdownBar({ getSlots: () => planSlots(program, plan, timeZone), timeZone, edition: festival.edition });
  countdown.node.hidden = true;
  // »Nu på scenerne« (spec 014): every stage now and next, right after the countdown – in both views, only when on.
  const allTimed = allSlots(program, timeZone);
  const stages = stagesBoard({ getSlots: () => allTimed, isPlanned: (id) => plan.has(id), timeZone });
  const mineBtn = el('button', { class: 'btn btn-small btn-ghost mine-toggle', type: 'button', 'aria-pressed': 'false', onclick: () => showMine(planView.hidden) });
  // With `plainType` (the minimalist look) the plan bar folds: one line with the count, the options when you open it.
  const fold = festival.plainType === true;
  // Friends' plans sit in the plan bar (not inside »Del plan«), so they are easy to find and remove (FR-015).
  const options = el('div', { class: 'plan-options' }, mineBtn, shareBtn, importBtn, fileInput, friendList);
  const planHead = fold
    ? el('button', { class: 'plan-head', type: 'button', 'aria-expanded': 'false', onclick: () => openOptions(options.hidden) },
      planCount, el('span', { class: 'plan-chev', 'aria-hidden': 'true' }, '▾'))
    : planCount;
  function openOptions(on) {
    if (!fold) return;
    options.hidden = !on;
    planHead.setAttribute('aria-expanded', String(on));
    if (!on && !panel.hidden) shareBtn.click(); // folding up closes the share panel too
  }
  openOptions(false);
  const planBar = el('div', { class: `plan-bar${fold ? ' foldable' : ''}` }, planHead, options, countdown.node);

  function showMine(on) {
    on = on && plan.size > 0;
    planView.hidden = !on;
    fullView.hidden = on;
    countdown.node.hidden = !on;
    mineBtn.setAttribute('aria-pressed', String(on));
    mineBtn.textContent = on ? 'Vis program' : 'Vis min plan';
    if (on) {
      openOptions(true); // so »Vis program« is right there
      drawMine();
      countdown.start();
    } else {
      countdown.stop();
      pagers.full?.select(choice); // the same day (or »Alle«) as in »Min plan«
    }
    const hash = on ? PLAN_HASH : '';
    if ((location.hash === PLAN_HASH) !== on) history.replaceState(null, '', location.pathname + location.search + hash);
  }

  function drawMine() {
    const mine = myPlan(program, plan);
    const clash = overlaps(planSlots(program, plan, timeZone));
    const note = (i) => (clash.has(i.id) ? el('p', { class: 'overlap-note' }, `⚠ Overlapper med ${clash.get(i.id).join(' og ')}`) : null);
    const cards = (items) => el('div', { class: 'band-list mine-list' }, items.map((i) => [card(i, { showStage: true, until: true }), note(i)]));
    const mineSections = [
      ...mine.days.map((day) => el('section', { class: 'day', 'aria-label': day.label, 'data-tab': tabLabel(day.label, day.date), 'data-key': day.date ?? day.label },
        el('header', { class: 'day-header' },
          el('h2', { class: 'day-name' }, day.label),
          day.date ? el('span', { class: 'day-date' }, formatDate(day.date)) : null,
          el('span', { class: 'day-count' }, count(day.timed.length + day.untimed.length))),
        day.timed.length ? cards(day.timed) : null,
        day.untimed.length ? [el('h3', { class: 'stage-name tba' }, 'Tid kommer senere'), cards(day.untimed)] : null)),
      mine.undated.length
        ? el('section', { class: 'day', 'aria-label': 'Dag annonceres senere', 'data-tab': 'Senere', 'data-key': 'senere' },
          el('header', { class: 'day-header' }, el('h2', { class: 'day-name' }, 'Dag annonceres senere'),
            el('span', { class: 'day-count' }, count(mine.undated.length))),
          cards(mine.undated))
        : [],
    ].flat();
    const mineDates = mine.days.map((d) => d.date);
    planView.replaceChildren(...pagesOf(mineSections, mineDates, 'mine', 'Dage i min plan'));
    countdown.refresh();
  }

  function updatePlanBar() {
    planCount.textContent = plan.size ? `📅 Min plan: ${count(plan.size)}` : '📅 Tryk på + for at lægge et navn i din plan';
    mineBtn.hidden = !plan.size;
    if (!plan.size && !planView.hidden) showMine(false);
    else if (!planView.hidden) drawMine();
    else mineBtn.textContent = 'Vis min plan';
    stages.refresh(); // plan marks on »Nu på scenerne«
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

  async function shareFile() {
    const link = planLink();
    if (!link) return;
    const byPerf = new Map(lineup.performances.map((p) => [p.id, p.artistId]));
    const artistIds = [...plan].map((id) => byPerf.get(id)).filter(Boolean);
    const name = planFileName({ initials: link.initials, festivalId: festival.id, year: lineup.year });
    const body = JSON.stringify(planFile({ initials: link.initials, festivalId: festival.id, year: lineup.year, artistIds, link: link.url }), null, 2);
    const file = new File([body], name, { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `${link.initials}s plan – ${festival.name} ${lineup.year}` });
        status('Delt som fil.');
        return;
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
    // No file sharing here: save it instead.
    const a = el('a', { href: URL.createObjectURL(file), download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    status(`Gemt som ${name} – send filen til dem, du deler med.`);
  }

  async function importFile() {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    panel.hidden = false;
    shareBtn.setAttribute('aria-expanded', 'true');
    if (file.size > 200_000) return status('Filen er for stor til at være en plan.');
    const p = readPlanText(await file.text(), { festivalId: festival.id, year: lineup.year, lineup });
    if (!p) return status('Filen kunne ikke læses som en plan – den hører måske til en anden festival eller et andet år.');
    friends = addFriend(friends, p, new Date().toISOString().slice(0, 10));
    write(fKey, friends);
    paintFriends();
    status(`✓ ${p.initials}s plan (${count(p.artistIds.length)}) er importeret og vises med ${p.initials} i programmet.`);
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
    const save = (next) => { friends = next; write(fKey, friends); paintFriends(); };
    friendList.hidden = !names.length;
    friendList.replaceChildren(...(names.length
      ? [el('span', { class: 'small' }, 'Venners planer: '), ...names.map(([initials, f]) => el('span', { class: 'friend-chip' },
        el('span', { class: 'friend-tag', style: `background:${f.color};color:${inkOn(f.color)}` }, initials),
        ` ${count(f.artistIds.length)} `,
        el('button', { class: 'friend-remove', type: 'button', 'aria-label': `Fjern ${initials}s plan`, title: `Fjern ${initials}s plan`, onclick: () => {
          const { [initials]: _, ...rest } = friends;
          save(rest);
        } }, '×'))),
      names.length > 1 ? el('button', { class: 'btn btn-small btn-ghost friend-clear', type: 'button', onclick: () => {
        if (globalThis.confirm?.(`Fjern alle ${names.length} venners planer fra denne festival?`) === false) return;
        save({});
      } }, 'Fjern alle') : null]
      : []));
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
    setRow(btn, on ? '📅' : '+', on ? 'Fjern fra plan' : 'Tilføj til plan');
  }

  function card(item, { showStage = false, style, until = false } = {}) {
    // Only the + button adds to the plan (owner's wish): a tap on the card or the name never does.
    const node = el('div', { class: 'band', 'data-id': item.id, 'data-artist': item.artistId, id: item.id, style },
    el('div', { class: 'band-main' },
      item.start ? el('span', { class: 'band-time' }, until ? `${item.start}–${endClock(item)}` : item.start) : null,
      el('a', { class: 'band-name', href: item.url, target: '_blank', rel: 'noopener' }, item.name,
        item.unconfirmed ? el('span', { class: 'unconfirmed', title: UNCONFIRMED }, ' ?', el('span', { class: 'sr-only' }, ` (${UNCONFIRMED})`)) : null,
        // With the card menu (plainType) the ♥ shows next to the name, as the plan shows in the frame.
        festival.plainType === true && likes ? el('span', { class: 'band-heart', hidden: true }, ' ♥', el('span', { class: 'sr-only' }, ' (kan lide)')) : null),
      el('span', { class: 'band-friends', hidden: true }),
      showStage && item.stage ? el('span', { class: 'band-stage' }, item.stage.name) : null),
    actions(item));
    setPlanned(node, plan.has(item.id), item);
    if (likes) setLiked(node, likes.has(item.artistId), item);
    return node;
  }

  // The card's buttons. With `plainType` (the compact look) they sit in a dropdown behind »⋯«: a list of rows with icon
  // and a short text (plan, favourite, Spotify, related bands – the band network, spec 022) that floats over the
  // programme below the button, so nothing else moves. Plan and ♥ still show on the card itself.
  const folded = festival.plainType === true;
  const row = (tag, attrs, icon, text) => el(tag, { ...attrs, class: `${attrs.class} menu-row`, role: 'menuitem' },
    el('span', { class: 'menu-icon', 'aria-hidden': 'true' }, icon), el('span', { class: 'menu-text' }, text));
  function actions(item) {
    if (!folded) {
      return el('div', { class: 'band-actions' },
        likes ? el('button', { class: 'band-like', type: 'button', onclick: () => like(item) }) : null,
        el('a', { class: 'band-spotify', href: spotifySearch(item.name), target: '_blank', rel: 'noopener', 'aria-label': `Søg efter ${item.name} på Spotify`, title: 'Spotify' }, '♫'),
        el('button', { class: 'band-plan', type: 'button', onclick: () => toggle(item) }));
    }
    const close = () => openMenu(menu.closest('.band'), false);
    const net = festival.bandMap === true ? row('a', { class: 'band-net', href: `${BASE}netvaerk/?f=${encodeURIComponent(festival.id)}&a=${encodeURIComponent(item.artistId)}` }, '', 'Relaterede bands') : null;
    if (net) net.querySelector('.menu-icon').innerHTML = CUBE_ICON; // static markup from this file, no data
    const menu = el('div', { class: 'band-menu', role: 'menu', 'aria-label': `Valg for ${item.name}` },
      row('button', { class: 'band-plan', type: 'button', onclick: () => toggle(item) }, '+', 'Tilføj til plan'),
      likes ? row('button', { class: 'band-like', type: 'button', onclick: () => like(item) }, '♡', 'Favorit') : null,
      row('a', { class: 'band-spotify', href: spotifySearch(item.name), target: '_blank', rel: 'noopener', onclick: close }, '♫', 'Spotify'),
      net);
    menu.inert = true; // closed: out of reach for keyboard and screen readers
    menu.addEventListener('keydown', (e) => {
      const items = [...menu.querySelectorAll('.menu-row')];
      const i = items.indexOf(document.activeElement);
      const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key];
      if (to !== undefined) { e.preventDefault(); items[(to + items.length) % items.length].focus(); }
    });
    const more = el('button', { class: 'band-more', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': `Valg for ${item.name}`, onclick: () => openMenu(more.closest('.band'), menu.inert) }, '⋯');
    return [more, menu];
  }
  // A menu row keeps its text; the plain buttons show only the icon.
  function setRow(btn, icon, text) {
    const i = btn.querySelector('.menu-icon');
    if (i) { i.textContent = icon; btn.querySelector('.menu-text').textContent = text; } else btn.textContent = icon;
  }

  // A small cube with linked dots (our own drawing, in the text colour) – clearer than an emoji.
  const CUBE_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">'
    + '<path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7z"/><path d="M3.5 7 12 11.5 20.5 7M12 11.5v10" opacity=".55"/>'
    + '<circle cx="12" cy="11.5" r="1.9" fill="currentColor"/><circle cx="7" cy="15" r="1.5" fill="currentColor"/>'
    + '<circle cx="16.5" cy="7.6" r="1.5" fill="currentColor"/><path d="M7 15 12 11.5 16.5 7.6" stroke-width="1.3"/></svg>';

  // The open dropdown is fixed to the screen under its »⋯« (above it when there is no room below), follows it when
  // the page or the timeline scrolls, and scrolls itself if it is taller than the room left.
  let openCard = null;
  function place(card) {
    const menu = card.querySelector('.band-menu');
    const b = card.querySelector('.band-more').getBoundingClientRect();
    const vw = document.documentElement.clientWidth; const vh = window.innerHeight;
    const width = Math.min(240, vw - 16);
    const below = vh - b.bottom - 8; const above = b.top - 8;
    const up = below < 180 && above > below;
    menu.style.width = `${width}px`;
    menu.style.left = `${Math.max(8, Math.min(vw - width - 8, b.right - width))}px`;
    menu.style.maxHeight = `${Math.max(120, (up ? above : below) - 4)}px`;
    menu.style.top = up ? '' : `${b.bottom + 4}px`;
    menu.style.bottom = up ? `${vh - b.top + 4}px` : '';
    menu.classList.toggle('menu-up', up);
    // Scrolled out of sight: close.
    if (b.bottom < 0 || b.top > vh) openMenu(card, false);
  }
  let raf = 0;
  const follow = () => { if (openCard && !raf) raf = requestAnimationFrame(() => { raf = 0; if (openCard) place(openCard); }); };
  function openMenu(card, on) {
    if (openCard && openCard !== card) openMenu(openCard, false);
    const menu = card.querySelector('.band-menu');
    const more = card.querySelector('.band-more');
    if (on) place(card);
    menu.inert = !on;
    card.classList.toggle('menu-open', on);
    more.setAttribute('aria-expanded', String(on));
    more.textContent = on ? '✕' : '⋯';
    openCard = on ? card : null;
    if (on) menu.querySelector('.menu-row')?.focus({ preventScroll: true });
  }
  if (folded) {
    // A tap anywhere else, or Escape, closes the open menu; scrolling and resizing move it along.
    document.addEventListener('pointerdown', (e) => { if (openCard && !openCard.contains(e.target)) openMenu(openCard, false); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && openCard) { const c = openCard; openMenu(c, false); c.querySelector('.band-more').focus(); }
    });
    document.addEventListener('scroll', follow, { capture: true, passive: true });
    window.addEventListener('resize', follow);
  }

  function setLiked(card, on, item) {
    card.classList.toggle('liked', on);
    const btn = card.querySelector('.band-like');
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', `${on ? 'Fjern' : 'Marker'} ${item.name} ${on ? 'fra' : 'som'} kan lide`);
    setRow(btn, on ? '♥' : '♡', on ? 'Fjern favorit' : 'Favorit');
    const heart = card.querySelector('.band-heart');
    if (heart) heart.hidden = !on;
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
    return el('section', { class: 'day', 'aria-label': day.label, 'data-tab': tabLabel(day.label, day.date), 'data-key': day.date ?? day.label },
      el('header', { class: 'day-header' },
        el('h2', { class: 'day-name' }, day.label),
        day.date ? el('span', { class: 'day-date' }, formatDate(day.date)) : null,
        el('span', { class: 'day-count' }, count(day.items.length)),
        toggleBtn),
      body);
  }

  fullView.append(...pagesOf([
    ...program.days.map(daySection),
    program.undated.length
      ? el('section', { class: 'day', 'aria-label': 'Dag annonceres senere', 'data-tab': 'Senere', 'data-key': 'senere' },
        el('header', { class: 'day-header' },
          el('h2', { class: 'day-name' }, 'Dag annonceres senere'),
          el('span', { class: 'day-count' }, count(program.undated.length))),
        el('div', { class: 'band-list' }, program.undated.map((i) => card(i, { showStage: true }))))
      : null,
  ].filter(Boolean), program.days.map((d) => d.date), 'full', 'Dage'));
  // The day tabs stick just under the plan bar.
  if (paged && 'ResizeObserver' in window) {
    new ResizeObserver(() => root.style.setProperty('--pager-top', `${planBar.offsetHeight}px`)).observe(planBar);
  }
  updatePlanBar();
  root.append(planBar, panel, stages.node, planView, fullView);
  stages.start();
  if (location.hash === PLAN_HASH) showMine(true);
  importFromLink();
  paintFriends();
  return root;
}
