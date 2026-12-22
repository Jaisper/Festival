// Snyd (spec 018): liar's dice for 2–6 players around one phone, with the leather cup from Mejer and Yatzy.
// Each player in turn shakes their own cup and peeks in secret, then passes the phone. Bids are said out loud. When
// someone calls »Snyd!«, enter the bid: every cup is lifted, the dice are counted (ones are jokers) and the loser
// loses a die. The game is kept on this phone; nothing is sent.
import { el, registerServiceWorker } from './core.js';
import { die } from './mejer.js';
import { initials } from './yatzy.js';
import { reduced, rattle, thud, CUP_SVG, dieNode, soundButton } from './dice-cup.js';
import { START_DICE, MIN_PLAYERS, MAX_PLAYERS, FACES, matches, resolve, loseDie, active, winner, onTable, bidLabel } from './snyd.js';

const GAME_KEY = 'snyd:game';
const NAMES_KEY = 'snyd:players';
const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

const app = document.getElementById('app');
const soundBtn = soundButton();
const topbar = () => el('nav', { class: 'topbar' }, el('a', { href: '../', class: 'back' }, '← Festivalsommer'), soundBtn);
const head = (sub) => el('header', { class: 'mj-head' }, el('h1', {}, 'Snyd'), el('p', { class: 'muted' }, sub));
const btn = (text, onClick, cls = '') => {
  const b = el('button', { class: `btn ${cls}`.trim(), type: 'button' }, text);
  b.addEventListener('click', onClick);
  return b;
};
const pips = (n) => '●'.repeat(n);

// ---------- Setup ----------
function setup() {
  const last = load(NAMES_KEY) ?? [];
  const inputs = Array.from({ length: MAX_PLAYERS }, (_, i) => el('input', {
    class: 'yz-name', type: 'text', maxlength: 3, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
    'aria-label': `Spiller ${i + 1} – initialer`, placeholder: `${i + 1}`, value: last[i] ?? '',
  }));
  const error = el('p', { class: 'yz-error', role: 'alert' });
  const form = el('form', { class: 'card yz-setup' },
    el('h2', {}, 'Hvem spiller?'),
    el('p', { class: 'muted' }, `2–6 spillere i den rækkefølge, I sidder. Alle starter med ${START_DICE} terninger.`),
    el('div', { class: 'yz-names' }, inputs), error,
    el('button', { class: 'btn', type: 'submit' }, '🎲 Start spillet'));
  for (const i of inputs) i.addEventListener('input', () => { i.value = initials(i.value); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const names = inputs.map((i) => initials(i.value)).filter(Boolean);
    if (names.length < MIN_PLAYERS) { error.textContent = 'Skriv mindst to spilleres initialer.'; return; }
    if (new Set(names).size !== names.length) { error.textContent = 'To spillere har samme initialer – gør dem forskellige.'; return; }
    save(NAMES_KEY, names);
    start(names);
  });
  app.replaceChildren(topbar(), head('Løgnerterninger · 2–6 spillere · enere er jokere'), form, rulesCard());
}

function start(names) {
  const game = { players: names.map((name) => ({ name, left: START_DICE, dice: [] })), phase: 'shake', turn: 0, starter: 0, shaken: [], call: null };
  save(GAME_KEY, game);
  play(game);
}

// ---------- The game ----------
function play(game) {
  const persist = () => save(GAME_KEY, game);
  const players = () => game.players;
  const alive = () => active(players());

  function render() {
    const w = winner(players());
    if (w) return renderWinner(w);
    if (game.phase === 'shake') return renderShake();
    if (game.phase === 'bid') return renderBid();
    if (game.phase === 'call') return renderCall();
    return renderReveal();
  }

  const lineup = (highlight) => el('ul', { class: 'sn-players', role: 'list' }, players().map((p) => el('li', {
    class: `sn-player${p.left ? '' : ' out'}${p.name === highlight ? ' now' : ''}`,
  }, el('strong', {}, p.name), el('span', { class: 'sn-pips', 'aria-label': `${p.left} terninger` }, p.left ? pips(p.left) : 'ude'))));

  // One player shakes their own cup and peeks; then the phone goes on.
  function renderShake() {
    const p = players()[game.turn];
    const faces = Array.from({ length: p.left }, () => dieNode());
    faces.forEach((f, i) => f.show(p.dice[i] ?? 6));
    const cup = el('button', { class: 'cup', type: 'button', 'aria-label': 'Dit bæger – hold for at kigge' });
    cup.innerHTML = CUP_SVG; // static markup from dice-cup.js, no data
    const board = el('div', { class: 'board sn-board' }, el('div', { class: 'dice' }, faces.map((f) => f.node)), cup);
    const seen = el('p', { class: 'sr-only', 'aria-live': 'polite' });
    const done = game.shaken.includes(p.name);
    const status = el('p', { class: 'mj-status', role: 'status' }, el('strong', {}, `${p.name}: `),
      done ? 'hold på bægeret for at kigge i skjul – send så telefonen videre.' : 'ryst dit bæger.');
    let busy = false;
    const shake = btn('🎲 Ryst', () => {
      if (busy || done) return;
      busy = true;
      shake.disabled = true;
      board.classList.add('shaking');
      const s = reduced.matches ? 0.6 : 1.0;
      rattle(s);
      setTimeout(() => {
        p.dice = Array.from({ length: p.left }, () => die());
        game.shaken.push(p.name);
        thud();
        persist();
        render();
      }, s * 1000);
    });
    shake.disabled = done;
    const nextP = nextAlive(game.turn);
    const allDone = alive().every((x) => game.shaken.includes(x.name));
    const next = btn(allDone ? 'Alle har rystet – meld!' : `Send videre til ${players()[nextP].name} →`, () => {
      if (allDone) game.phase = 'bid';
      else game.turn = nextP;
      persist();
      render();
    }, done ? '' : 'btn-ghost');
    next.disabled = !done;

    const peek = (on) => {
      if (on && !game.shaken.includes(p.name)) return;
      board.classList.toggle('peek', on);
      if (on) seen.textContent = `Du har ${p.dice.join(', ')}`;
    };
    board.addEventListener('pointerdown', (e) => {
      if (!game.shaken.includes(p.name)) return;
      e.preventDefault();
      board.setPointerCapture?.(e.pointerId);
      peek(true);
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) board.addEventListener(ev, () => peek(false));
    board.addEventListener('contextmenu', (e) => e.preventDefault());
    cup.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); peek(true); } });
    cup.addEventListener('keyup', () => peek(false));

    app.replaceChildren(topbar(), head(`${onTable(players())} terninger på bordet`), lineup(p.name), board, status, seen,
      el('div', { class: 'mj-row' }, shake, next), endRow(), rulesCard());
  }

  // Everyone has shaken: bids go round out loud. Each can still peek at their own cup.
  function renderBid() {
    const cups = alive().map((p) => {
      const faces = p.dice.map((d) => { const f = dieNode(); f.show(d); return f.node; });
      const cup = el('div', { class: 'cup', 'aria-hidden': 'true' });
      cup.innerHTML = CUP_SVG;
      const mini = el('button', { class: 'sn-mini', type: 'button', 'aria-label': `${p.name}s bæger – hold for at kigge` },
        el('div', { class: 'board sn-mini-board' }, el('div', { class: 'dice' }, faces), cup), el('strong', {}, p.name), el('span', { class: 'sn-pips' }, pips(p.left)));
      const board = mini.firstChild;
      mini.addEventListener('pointerdown', (e) => { e.preventDefault(); mini.setPointerCapture?.(e.pointerId); board.classList.add('peek'); });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) mini.addEventListener(ev, () => board.classList.remove('peek'));
      mini.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); board.classList.add('peek'); } });
      mini.addEventListener('keyup', () => board.classList.remove('peek'));
      mini.addEventListener('contextmenu', (e) => e.preventDefault());
      return mini;
    });
    const starter = players()[game.starter ?? 0];
    app.replaceChildren(topbar(), head(`${onTable(players())} terninger på bordet`),
      el('div', { class: 'sn-cups' }, cups),
      el('p', { class: 'mj-status', role: 'status' }, 'Meld højt på skift – fx »fem 4\'ere«. Højere bud: flere terninger, eller samme antal af højere øjne. Hold på dit eget bæger for at kigge igen.'),
      el('p', { class: 'muted small' }, `${starter.name} begynder.`),
      el('div', { class: 'mj-row' }, btn('🫵 Snyd!', () => { game.phase = 'call'; persist(); render(); }, 'sn-call')),
      endRow(), rulesCard());
  }

  // Who bid what, and who called.
  function renderCall() {
    const c = game.call ?? (game.call = { n: Math.min(3, onTable(players())), face: 4, bidder: null, caller: null });
    const choose = (key, label) => el('fieldset', { class: 'sn-choose' }, el('legend', {}, label), alive().map((p) => {
      const b = btn(p.name, () => { c[key] = p.name; persist(); render(); }, c[key] === p.name ? 'sel' : 'btn-ghost');
      b.setAttribute('aria-pressed', String(c[key] === p.name));
      return b;
    }));
    const max = onTable(players());
    const stepper = el('div', { class: 'sn-stepper' },
      btn('−', () => { c.n = Math.max(1, c.n - 1); render(); }, 'btn-ghost'),
      el('output', { 'aria-live': 'polite' }, String(c.n)),
      btn('+', () => { c.n = Math.min(max, c.n + 1); render(); }, 'btn-ghost'));
    const faces = el('div', { class: 'sn-faces', role: 'group', 'aria-label': 'Øjne' }, FACES.map((f) => {
      const d = dieNode(); d.show(f);
      const b = el('button', { class: `sn-face${c.face === f ? ' sel' : ''}`, type: 'button', 'aria-pressed': String(c.face === f), 'aria-label': `${f}'ere` }, d.node);
      b.addEventListener('click', () => { c.face = f; render(); });
      return b;
    }));
    const error = el('p', { class: 'yz-error', role: 'alert' });
    const lift = btn('⬆ Løft alle bægre', () => {
      if (!c.bidder || !c.caller) { error.textContent = 'Vælg hvem der meldte, og hvem der sagde snyd.'; return; }
      if (c.bidder === c.caller) { error.textContent = 'Det kan ikke være den samme.'; return; }
      game.result = resolve(players(), c);
      game.phase = 'reveal';
      persist();
      rattle(0.15);
      render();
    });
    app.replaceChildren(topbar(), head('Snyd!'),
      el('section', { class: 'card sn-form' },
        el('h2', {}, 'Hvad var buddet?'),
        el('div', { class: 'sn-bid' }, stepper, faces),
        el('p', { class: 'muted small' }, 'Enere tæller som jokere.'),
        choose('bidder', 'Hvem meldte?'), choose('caller', 'Hvem sagde snyd?'), error,
        el('div', { class: 'mj-row' }, lift, btn('Fortryd', () => { game.phase = 'bid'; persist(); render(); }, 'btn-ghost'))),
      rulesCard());
  }

  // Every cup lifted, matching dice marked, the loser loses a die.
  function renderReveal() {
    const { call: c, result: r } = game;
    const rows = alive().map((p) => el('li', { class: 'sn-reveal-row' }, el('strong', {}, p.name),
      el('div', { class: 'sn-reveal-dice' }, p.dice.map((d) => {
        const f = dieNode(); f.show(d);
        f.node.classList.add(matches(d, c.face) ? 'hit' : 'miss');
        return f.node;
      }))));
    const next = btn('Næste runde 🎲', () => {
      if (!r.applied) {
        game.players = loseDie(players(), r.loser);
        r.applied = true;
      }
      const loser = players().find((p) => p.name === r.loser);
      // The loser starts the next round – or the next one still in, if they are out.
      const li = players().indexOf(loser);
      game.turn = loser.left ? li : nextAlive(li);
      game.starter = game.turn;
      game.phase = 'shake';
      game.shaken = [];
      game.call = null;
      game.result = null;
      for (const p of players()) p.dice = [];
      persist();
      render();
    });
    thud();
    app.replaceChildren(topbar(), head(bidLabel(c)),
      el('ul', { class: 'sn-reveal', role: 'list' }, rows),
      el('p', { class: 'mj-status sn-verdict', role: 'status' },
        el('strong', { class: r.holds ? 'ok' : 'lie' }, r.holds ? 'Det passer!' : 'Snyd!'),
        ` Der er ${r.actual} (enere med). `, el('strong', {}, r.loser), ' mister en terning.'),
      el('div', { class: 'mj-row' }, next), endRow(), rulesCard());
  }

  function renderWinner(w) {
    app.replaceChildren(topbar(), head('Snyd'), lineup(w.name),
      el('p', { class: 'mj-status sn-verdict', role: 'status' }, el('strong', {}, `🏆 ${w.name} vinder!`)),
      el('div', { class: 'mj-row' },
        btn('🎲 Nyt spil, samme spillere', () => start(players().map((p) => p.name))),
        btn('Nye spillere', () => { localStorage.removeItem(GAME_KEY); setup(); }, 'btn-ghost')),
      rulesCard());
  }

  function nextAlive(i) {
    const ps = players();
    for (let k = 1; k <= ps.length; k++) {
      const j = (i + k) % ps.length;
      if (ps[j].left > 0) return j;
    }
    return i;
  }

  const endRow = () => el('div', { class: 'mj-row' }, btn('Afslut spillet', () => {
    if (confirm('Afslut spillet?')) { localStorage.removeItem(GAME_KEY); setup(); }
  }, 'btn-ghost btn-small'));

  render();
}

function rulesCard() {
  return el('details', { class: 'card mj-rules' },
    el('summary', {}, 'Sådan spiller man Snyd'),
    el('p', {}, `Alle starter med ${START_DICE} terninger. Hver spiller ryster sit bæger og kigger i skjul; send telefonen videre.`),
    el('p', {}, 'Meld så højt på skift, hvor mange der mindst er af én slags blandt alle terninger på bordet – fx »fem 4\'ere«. Enere tæller som jokere. Næste bud skal være højere: flere terninger, eller samme antal af højere øjne.'),
    el('p', {}, 'Tror du ikke på buddet, siger du »Snyd!«: alle løfter. Passer buddet, mister den, der sagde snyd, en terning – ellers mister den, der meldte. Taberen starter næste runde. Uden terninger er man ude; den sidste tilbage vinder.'));
}

registerServiceWorker();
const saved = load(GAME_KEY);
if (saved?.players?.length) play(saved);
else setup();
