// Mejer (spec 016): a leather dice cup on a green board. The dice change only when the cup is shaken – press »Ryst« –
// with the sound of dice in leather, and a thud when the cup is set down. Hold the cup to peek; »Løft«
// shows everyone. The bid is said out loud; the next player lifts or shakes again.
// Sound is made on the phone (Web Audio, no files); nothing is sent.
import { el, registerServiceWorker } from './core.js';
import { roll, value, label } from './mejer.js';
import { reduced, rattle, thud, CUP_SVG, dieNode, soundButton } from './dice-cup.js';

// ---------- The game ----------
function main() {
  registerServiceWorker();
  const app = document.getElementById('app');
  const d1 = dieNode();
  const d2 = dieNode();
  let dice = roll();
  d1.show(dice[0]);
  d2.show(dice[1]);

  const cup = el('button', { class: 'cup', type: 'button', 'aria-label': 'Raflebæger – hold for at kigge' });
  cup.innerHTML = CUP_SVG; // static markup from this file, no data
  const board = el('div', { class: 'board mj-board' }, el('div', { class: 'dice' }, d1.node, d2.node), cup);
  const status = el('p', { class: 'mj-status', role: 'status' });
  const seen = el('p', { class: 'sr-only', 'aria-live': 'polite' });
  const shakeBtn = el('button', { class: 'btn mj-shake', type: 'button' }, '🎲 Ryst');
  const peekBtn = el('button', { class: 'btn btn-ghost', type: 'button' }, '👀 Kig (hold)');
  const liftBtn = el('button', { class: 'btn btn-ghost', type: 'button' }, '⬆ Løft');
  const soundBtn = soundButton();

  // The bid is said out loud – the app only shakes, hides and shows.
  let phase = 'start'; // start | closed (shaken, cup down) | lifted
  let shaking = false;

  function render() {
    shakeBtn.disabled = shaking;
    peekBtn.disabled = liftBtn.disabled = phase !== 'closed' || shaking;
    cup.disabled = phase !== 'closed' || shaking;
    if (phase === 'start') status.textContent = 'Ryst bægeret for at starte.';
    if (phase === 'closed') status.textContent = 'Hold på bægeret for at kigge i skjul. Sig dit bud højt og send telefonen videre – den næste løfter eller ryster selv.';
  }

  function settle() {
    dice = roll();
    d1.show(dice[0]);
    d2.show(dice[1]);
    thud();
    phase = 'closed';
    shaking = false;
    board.classList.remove('shaking');
    render();
  }

  function startShaking() {
    shaking = true;
    board.classList.remove('lifted', 'peek');
    board.classList.add('shaking');
    render();
  }

  // Shake by button: a short shake with sound, then the cup is set down with the new dice.
  function shakeOnce() {
    if (shaking) return;
    startShaking();
    const s = reduced.matches ? 0.6 : 1.1;
    rattle(s);
    setTimeout(settle, s * 1000);
  }

  // Peek: hold anywhere on the board (or the button). The cup tips well clear of the dice; the pointer is captured, so
  // the cup moving away from under the finger does not close it.
  const peek = (on) => {
    if (on && (phase !== 'closed' || shaking)) return;
    board.classList.toggle('peek', on);
    if (on) seen.textContent = `Du har ${dice[0]} og ${dice[1]} – ${label(value(dice))}`;
  };
  for (const target of [board, peekBtn]) {
    target.addEventListener('pointerdown', (e) => {
      if (phase !== 'closed') return;
      e.preventDefault();
      target.setPointerCapture?.(e.pointerId);
      peek(true);
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) target.addEventListener(ev, () => peek(false));
    target.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  for (const target of [cup, peekBtn]) {
    target.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); peek(true); } });
    target.addEventListener('keyup', () => peek(false));
  }

  shakeBtn.addEventListener('click', shakeOnce);
  liftBtn.addEventListener('click', () => {
    phase = 'lifted';
    board.classList.remove('peek');
    board.classList.add('lifted');
    status.replaceChildren(el('strong', {}, `${dice[0]} og ${dice[1]} – ${label(value(dice))}`), '. Ryst for at gå videre.');
    seen.textContent = status.textContent;
    render();
  });

  const rules = el('details', { class: 'card mj-rules' },
    el('summary', {}, 'Sådan spiller man Mejer'),
    el('p', {}, 'Ryst, kig i skjul, og sig et bud højt, der er højere end det forrige – sandt eller løgn. Send telefonen videre. Den næste løfter, hvis de tror, du lyver; ellers tror de på det, ryster selv og skal melde højere.'),
    el('p', {}, 'Løfter man, og buddet passer, taber den, der løftede. Er det løgn, taber den, der meldte.'),
    el('p', {}, el('strong', {}, 'Højest først: '), 'Mejer (2-1), Lille Mejer (3-1), par seksere … par enere, derefter 65, 64, 63, 62, 61, 54 … 32. Højeste terning læses først. Mejer kan ikke slås.'));

  app.replaceChildren(
    el('nav', { class: 'topbar' }, el('a', { href: '../', class: 'back' }, '← Festivalsommer'), soundBtn),
    el('header', { class: 'mj-head' }, el('h1', {}, 'Mejer'), el('p', { class: 'muted' }, 'Raflebæger – tryk »Ryst«')),
    board, status, seen, el('div', { class: 'mj-row' }, shakeBtn, peekBtn, liftBtn), rules);
  render();
}

main();
