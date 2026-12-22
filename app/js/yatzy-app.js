// Yatzy (spec 017): up to six players around one phone, a shared score card with their initials, and the leather dice
// cup from Mejer. Shake (»Ryst«) up to three times, tap dice to hold them, then tap a row in your column to write it.
// The game is kept on this phone (localStorage) so it survives closing the app; nothing is sent.
import { el, registerServiceWorker } from './core.js';
import { die } from './mejer.js';
import { reduced, rattle, thud, CUP_SVG, dieNode, soundButton } from './dice-cup.js';
import { ROWS, UPPER, DICE, THROWS, MAX_PLAYERS, BONUS_AT, upperSum, bonus, total, filled, winners, initials } from './yatzy.js';

const GAME_KEY = 'yatzy:game';
const NAMES_KEY = 'yatzy:players';
const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

const app = document.getElementById('app');
const soundBtn = soundButton();
const topbar = () => el('nav', { class: 'topbar' }, el('a', { href: '../', class: 'back' }, '← Festivalsommer'), soundBtn);
const head = (sub) => el('header', { class: 'mj-head' }, el('h1', {}, 'Yatzy'), el('p', { class: 'muted' }, sub));

// Safari (iPad) can keep stale pixels of dice that changed; promoting the board to its own layer for two frames makes
// it paint the board afresh.
function repaint(node) {
  node.style.transform = 'translateZ(0)';
  requestAnimationFrame(() => requestAnimationFrame(() => { node.style.transform = ''; }));
}

// ---------- Setup: who is playing ----------
function setup() {
  const last = load(NAMES_KEY) ?? [];
  const inputs = Array.from({ length: MAX_PLAYERS }, (_, i) => el('input', {
    class: 'yz-name', type: 'text', maxlength: 3, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
    'aria-label': `Spiller ${i + 1} – initialer`, placeholder: `${i + 1}`, value: last[i] ?? '',
  }));
  const error = el('p', { class: 'yz-error', role: 'alert' });
  const form = el('form', { class: 'card yz-setup' },
    el('h2', {}, 'Hvem spiller?'),
    el('p', { class: 'muted' }, 'Op til 6 spillere – skriv initialer (højst 3 tegn). Telefonen går på omgang.'),
    el('div', { class: 'yz-names' }, inputs),
    error,
    el('button', { class: 'btn', type: 'submit' }, '🎲 Start spillet'));
  for (const i of inputs) i.addEventListener('input', () => { i.value = initials(i.value); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const names = inputs.map((i) => initials(i.value)).filter(Boolean);
    if (!names.length) { error.textContent = 'Skriv mindst én spillers initialer.'; return; }
    if (new Set(names).size !== names.length) { error.textContent = 'To spillere har samme initialer – gør dem forskellige.'; return; }
    save(NAMES_KEY, names);
    const game = { players: names.map((name) => ({ name, sheet: {} })), turn: 0, dice: Array(DICE).fill(6), held: Array(DICE).fill(false), throws: 0, undo: null };
    save(GAME_KEY, game);
    play(game);
  });
  app.replaceChildren(topbar(), head('Op til 6 spillere · fælles pointkort · raflebæger'), form, rulesCard());
  inputs[0].focus();
}

// ---------- The game ----------
function play(game) {
  const faces = Array.from({ length: DICE }, () => dieNode());
  const dieBtns = faces.map((f, i) => {
    const b = el('button', { class: 'yz-die', type: 'button' }, f.node);
    b.addEventListener('click', () => toggleHold(i));
    return b;
  });
  faces.forEach((f, i) => f.show(game.dice[i]));

  const cup = el('div', { class: 'cup', 'aria-hidden': 'true' });
  cup.innerHTML = CUP_SVG; // static markup from dice-cup.js, no data
  const tableDice = el('div', { class: 'dice yz-dice' });
  tableDice.append(...dieBtns);
  const board = el('div', { class: 'board yz-board' }, tableDice, cup);
  const tray = el('div', { class: 'yz-tray', 'aria-label': 'Holdte terninger' });
  const status = el('p', { class: 'mj-status yz-status', role: 'status' });
  const shakeBtn = el('button', { class: 'btn mj-shake', type: 'button' });
  const undoBtn = el('button', { class: 'btn btn-ghost', type: 'button' }, '↶ Fortryd');
  const card = el('div', { class: 'yz-card-wrap' });
  const endRow = el('div', { class: 'mj-row' });
  let busy = false;

  const current = () => game.players[game.turn];
  const over = () => game.players.every((p) => filled(p.sheet));
  const persist = () => save(GAME_KEY, game);

  function render() {
    // Dice: each keeps its own place on the board (nothing is moved – Safari left trails when dice were moved between
    // containers); a held die leaves its place empty and is shown in the tray.
    const canHold = !busy && game.throws > 0 && !over(); // also after the last throw: lay the dice out to see them
    dieBtns.forEach((b, i) => {
      b.disabled = !canHold || game.held[i];
      b.classList.toggle('away', game.held[i]);
      b.setAttribute('aria-hidden', String(game.held[i]));
      b.setAttribute('aria-label', `Terning ${game.dice[i]} – hold`);
    });
    tray.replaceChildren(...game.held.map((h, i) => {
      if (!h) return null;
      const f = dieNode();
      f.show(game.dice[i]);
      const t = el('button', { class: 'yz-die held', type: 'button', 'aria-label': `Terning ${game.dice[i]}, holdes – slip` }, f.node);
      t.disabled = !canHold;
      t.addEventListener('click', () => toggleHold(i));
      return t;
    }).filter(Boolean));
    repaint(board);
    board.classList.toggle('lifted', game.throws > 0 && !busy);
    tray.classList.toggle('empty', !game.held.some(Boolean));
    const left = THROWS - game.throws;
    shakeBtn.textContent = game.throws === 0 ? '🎲 Ryst' : left ? `🎲 Ryst igen (${left} tilbage)` : 'Ingen kast tilbage';
    shakeBtn.disabled = busy || left === 0 || game.held.every(Boolean) || over();
    shakeBtn.hidden = over();
    undoBtn.hidden = !game.undo || game.throws > 0 || busy;

    if (over()) {
      const w = winners(game.players);
      status.replaceChildren(el('strong', {}, w.length > 1 ? `Uafgjort: ${w.map((p) => p.name).join(' og ')}` : `${w[0].name} vinder!`),
        ` – ${total(w[0].sheet)} point.`);
      endRow.replaceChildren(
        button('🎲 Nyt spil, samme spillere', () => newGame(game.players.map((p) => p.name))),
        button('Nye spillere', () => { localStorage.removeItem(GAME_KEY); setup(); }, 'btn-ghost'));
    } else {
      const p = current();
      status.replaceChildren(el('strong', {}, `Tur: ${p.name}`), game.throws === 0
        ? ' – ryst bægeret.'
        : game.throws < THROWS ? ' – tryk på terninger for at holde dem, ryst igen eller skriv en række.' : ' – vælg en række i din kolonne.');
      endRow.replaceChildren(button('Afslut spillet', () => {
        if (confirm('Afslut spillet? Pointkortet slettes.')) { localStorage.removeItem(GAME_KEY); setup(); }
      }, 'btn-ghost btn-small'));
    }
    card.replaceChildren(scoreCard());
  }

  const button = (text, onClick, cls = '') => {
    const b = el('button', { class: `btn ${cls}`.trim(), type: 'button' }, text);
    b.addEventListener('click', onClick);
    return b;
  };

  function scoreCard() {
    const canWrite = game.throws > 0 && !busy && !over();
    const cols = game.players.map((p, i) => ({ p, now: i === game.turn && !over() }));
    const th = (c) => el('th', { scope: 'col', class: c.now ? 'now' : '' }, c.p.name);
    const cell = (c, r) => {
      const v = c.p.sheet[r.id];
      if (v != null) return el('td', { class: c.now ? 'now' : '' }, v === 0 ? '–' : String(v));
      if (!(c.now && canWrite)) return el('td', { class: c.now ? 'now' : '' });
      const pts = r.score(game.dice);
      const b = el('button', { class: `yz-pick${pts ? '' : ' zero'}`, type: 'button', 'aria-label': `Skriv ${pts || 'streg'} i ${r.label} for ${c.p.name}` }, pts ? String(pts) : '–');
      b.addEventListener('click', () => write(r, pts));
      return el('td', { class: 'now' }, b);
    };
    const sumRow = (label, f, cls) => el('tr', { class: cls }, el('th', { scope: 'row' }, label),
      cols.map((c) => el('td', { class: c.now ? 'now' : '' }, f(c.p.sheet))));
    const rowsOf = (list) => list.map((r) => el('tr', {}, el('th', { scope: 'row' }, r.label, r.hint ? el('small', {}, ` ${r.hint}`) : null), cols.map((c) => cell(c, r))));
    return el('table', { class: 'yz-card' },
      el('caption', { class: 'sr-only' }, 'Pointkort'),
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, ''), cols.map(th))),
      el('tbody', {},
        rowsOf(UPPER),
        sumRow('Sum', (s) => String(upperSum(s)), 'yz-sum'),
        sumRow(`Bonus (${BONUS_AT}+)`, (s) => (bonus(s) ? String(bonus(s)) : UPPER.every((r) => s[r.id] != null) ? '–' : ''), 'yz-sum'),
        rowsOf(ROWS.filter((r) => !r.upper)),
        sumRow('Total', (s) => String(total(s)), 'yz-total')));
  }

  function toggleHold(i) {
    if (busy || game.throws === 0 || over()) return;
    game.held[i] = !game.held[i];
    persist();
    render();
  }

  function write(r, pts) {
    const p = current();
    p.sheet[r.id] = pts;
    game.undo = { turn: game.turn, row: r.id, dice: [...game.dice], held: [...game.held], throws: game.throws };
    // Next player who still has rows left.
    for (let k = 1; k <= game.players.length; k++) {
      const t = (game.turn + k) % game.players.length;
      if (!filled(game.players[t].sheet)) { game.turn = t; break; }
    }
    game.throws = 0;
    game.held = Array(DICE).fill(false);
    persist();
    render();
  }

  undoBtn.addEventListener('click', () => {
    const u = game.undo;
    if (!u) return;
    delete game.players[u.turn].sheet[u.row];
    Object.assign(game, { turn: u.turn, dice: u.dice, held: u.held, throws: u.throws, undo: null });
    persist();
    render();
  });

  // Shake: the cup comes down over the free dice, rattles, lands with a thud and lifts again – only then are the dice new.
  shakeBtn.addEventListener('click', () => {
    if (shakeBtn.disabled) return;
    busy = true;
    game.undo = null;
    render();
    board.classList.add('shaking');
    const s = reduced.matches ? 0.6 : 1.0;
    setTimeout(() => rattle(s), 200);
    setTimeout(() => {
      game.dice = game.dice.map((d, i) => (game.held[i] ? d : die()));
      faces.forEach((f, i) => { if (!game.held[i]) f.show(game.dice[i]); });
      game.throws += 1;
      thud();
      board.classList.remove('shaking');
      persist();
      setTimeout(() => { busy = false; render(); }, 350);
    }, 200 + s * 1000);
  });

  app.replaceChildren(topbar(), head('Raflebæger · op til 6 spillere'),
    board, tray, status, el('div', { class: 'mj-row' }, shakeBtn, undoBtn), card, endRow, rulesCard());
  render();
}

function newGame(names) {
  const game = { players: names.map((name) => ({ name, sheet: {} })), turn: 0, dice: Array(DICE).fill(6), held: Array(DICE).fill(false), throws: 0, undo: null };
  save(GAME_KEY, game);
  play(game);
}

function rulesCard() {
  return el('details', { class: 'card mj-rules' },
    el('summary', {}, 'Sådan spiller man Yatzy'),
    el('p', {}, 'På sin tur ryster man op til 3 gange. Tryk på terninger for at holde dem mellem kastene. Skriv så kastet i én tom række i din kolonne – passer det ikke nogen steder, skriver du en streg (0).'),
    el('p', {}, el('strong', {}, 'Øverst: '), `enere til seksere – summen af de øjne. Får du ${BONUS_AT} eller mere i alt, får du 50 i bonus (3 af hver = 63).`),
    el('p', {}, el('strong', {}, 'Nederst: '), '1 par, 2 par (to forskellige), 3 ens og 4 ens tæller øjnene. Lille straight 1-2-3-4-5 = 15, stor straight 2-3-4-5-6 = 20, hus (3 + 2 forskellige) = summen, chance = summen, yatzy (5 ens) = 50.'),
    el('p', {}, 'Når alle rækker er fyldt, vinder den med flest point.'));
}

registerServiceWorker();
const saved = load(GAME_KEY);
if (saved?.players?.length) play(saved);
else setup();
