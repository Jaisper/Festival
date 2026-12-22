// Mejer (spec 016): a leather dice cup on a green board. The dice change only when the cup is shaken – shake the phone
// or press »Ryst« – with the sound of dice in leather, and a thud when the cup is set down. Hold the cup to peek; »Løft«
// shows everyone. The bid is said out loud; the next player lifts or shakes again.
// Sound is made on the phone (Web Audio, no files); nothing is sent.
import { el, registerServiceWorker } from './core.js';
import { roll, value, label } from './mejer.js';

const SOUND_KEY = 'mejer:sound';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- Sound: dice rattling in a leather cup, and the thud when it is set down ----------
let ctx = null;
let master = null;
let noise = null;
let soundOn = localStorage.getItem(SOUND_KEY) !== 'off';

function audio() {
  if (!soundOn) return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// One burst of filtered noise: a die against a die (high, hard) or against the leather (low, soft).
function burst(c, t, { freq, q, gain, length, type = 'bandpass' }) {
  const src = c.createBufferSource();
  src.buffer = noise;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.8, length + 0.02);
}
const clack = (c, t, s = 1) => burst(c, t, { freq: 2400 + Math.random() * 2600, q: 5, gain: 0.55 * s, length: 0.035 + Math.random() * 0.02 });
const leather = (c, t, s = 1) => burst(c, t, { freq: 380 + Math.random() * 200, q: 1.2, gain: 0.5 * s, length: 0.07, type: 'lowpass' });

// Schedule rattling from now for `seconds`.
function rattle(seconds) {
  const c = audio();
  if (!c) return;
  let t = c.currentTime + 0.01;
  const end = t + seconds;
  while (t < end) {
    const s = 0.5 + Math.random() * 0.5;
    if (Math.random() < 0.35) leather(c, t, s);
    clack(c, t, s);
    if (Math.random() < 0.3) clack(c, t + 0.012 + Math.random() * 0.02, s * 0.6);
    t += 0.028 + Math.random() * 0.07;
  }
}

// The cup hits the board: a deep thud, then the dice settle.
function thud() {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + 0.01;
  burst(c, t, { freq: 160, q: 0.8, gain: 0.9, length: 0.2, type: 'lowpass' });
  const o = c.createOscillator();
  const g = c.createGain();
  o.frequency.setValueAtTime(95, t);
  o.frequency.exponentialRampToValueAtTime(45, t + 0.16);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.6, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + 0.22);
  clack(c, t + 0.05, 0.5);
  clack(c, t + 0.11, 0.3);
}

// ---------- Graphics ----------
const CUP_SVG = `
<svg viewBox="0 0 200 230" aria-hidden="true">
  <defs>
    <linearGradient id="leather" x1="0" x2="1">
      <stop offset="0" stop-color="#2a1208"/><stop offset=".22" stop-color="#7a3d19"/><stop offset=".45" stop-color="#b8692f"/>
      <stop offset=".6" stop-color="#9a5224"/><stop offset=".85" stop-color="#5a2a10"/><stop offset="1" stop-color="#220e05"/>
    </linearGradient>
    <linearGradient id="band" x1="0" x2="1">
      <stop offset="0" stop-color="#1c0b04"/><stop offset=".45" stop-color="#6e3514"/><stop offset="1" stop-color="#160803"/>
    </linearGradient>
    <radialGradient id="top" cx=".45" cy=".4" r=".7"><stop offset="0" stop-color="#8a4a22"/><stop offset="1" stop-color="#3a1a0a"/></radialGradient>
    <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3" result="n"/>
      <feColorMatrix in="n" type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope=".18"/></feComponentTransfer>
      <feComposite in2="SourceGraphic" operator="in"/></filter>
  </defs>
  <path id="body" d="M28 208 Q22 120 46 26 Q100 14 154 26 Q178 120 172 208 Q100 224 28 208Z" fill="url(#leather)"/>
  <path d="M28 208 Q22 120 46 26 Q100 14 154 26 Q178 120 172 208 Q100 224 28 208Z" fill="#000" filter="url(#grain)"/>
  <path d="M27 186 Q100 200 173 186 L172 208 Q100 224 28 208Z" fill="url(#band)"/>
  <path d="M30 192 Q100 206 170 192" fill="none" stroke="#e8c79a" stroke-width="1.6" stroke-dasharray="5 4" opacity=".85"/>
  <path d="M43 40 Q100 30 157 40 L159 54 Q100 44 41 54Z" fill="url(#band)"/>
  <path d="M43 47 Q100 38 157 47" fill="none" stroke="#e8c79a" stroke-width="1.4" stroke-dasharray="5 4" opacity=".8"/>
  <ellipse cx="100" cy="25" rx="54" ry="10" fill="url(#top)" stroke="#1c0b04" stroke-width="1.5"/>
  <path d="M72 60 Q64 130 70 196" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".12"/>
  <path d="M84 62 Q80 130 84 196" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".14"/>
</svg>`;

const PIPS = { 1: [5], 2: [3, 7], 3: [3, 5, 7], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
function dieNode() {
  const face = el('div', { class: 'die' });
  return {
    node: face,
    show(n) {
      face.replaceChildren(...Array.from({ length: 9 }, (_, i) => el('span', { class: PIPS[n].includes(i + 1) ? 'pip on' : 'pip' })));
      face.style.setProperty('--tilt', `${Math.round(Math.random() * 40 - 20)}deg`);
      face.style.setProperty('--dx', `${Math.round(Math.random() * 14 - 7)}px`);
      face.style.setProperty('--dy', `${Math.round(Math.random() * 14 - 7)}px`);
    },
  };
}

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
  const board = el('div', { class: 'board' }, el('div', { class: 'dice' }, d1.node, d2.node), cup);
  const status = el('p', { class: 'mj-status', role: 'status' });
  const seen = el('p', { class: 'sr-only', 'aria-live': 'polite' });
  const shakeBtn = el('button', { class: 'btn mj-shake', type: 'button' }, '🎲 Ryst');
  const peekBtn = el('button', { class: 'btn btn-ghost', type: 'button' }, '👀 Kig (hold)');
  const liftBtn = el('button', { class: 'btn btn-ghost', type: 'button' }, '⬆ Løft');
  const soundBtn = el('button', { class: 'btn btn-small btn-ghost mj-sound', type: 'button', 'aria-pressed': String(soundOn) });

  // The bid is said out loud – the app only shakes, hides and shows.
  let phase = 'start'; // start | closed (shaken, cup down) | lifted
  let shaking = false;

  const paintSound = () => {
    soundBtn.textContent = soundOn ? '🔊 Lyd til' : '🔇 Lyd fra';
    soundBtn.setAttribute('aria-pressed', String(soundOn));
  };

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
    landedAt = performance.now();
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
    askMotion();
    startShaking();
    const s = reduced.matches ? 0.6 : 1.1;
    rattle(s);
    setTimeout(settle, s * 1000);
  }

  // Shake by moving the phone: rattles while it moves, lands when it stops.
  const SHAKE_HARD = 22; // m/s² without gravity – a firm shake; a hand-over stays well below
  const SHAKE_QUIET = 8;
  let jolts = [];
  let landedAt = 0;
  let quietSince = 0;
  let loop = null;
  function onMotion(e) {
    const a = e.acceleration?.x != null ? e.acceleration : null;
    const g = e.accelerationIncludingGravity;
    const mag = a ? Math.hypot(a.x, a.y, a.z) : g ? Math.abs(Math.hypot(g.x, g.y, g.z) - 9.81) : 0;
    const now = performance.now();
    // A real shake, not handing the phone over: at least 4 hard jolts within 0.8 s, and not right after the cup landed.
    if (mag > SHAKE_HARD) jolts = [...jolts.filter((t) => now - t < 800), now];
    if (!shaking && jolts.length >= 4 && now - landedAt > 1200) {
      jolts = [];
      startShaking();
      rattle(0.25);
      loop = setInterval(() => rattle(0.25), 230);
      quietSince = 0;
    } else if (shaking && loop) {
      if (mag > SHAKE_QUIET) quietSince = 0;
      else if (!quietSince) quietSince = now;
      else if (now - quietSince > 350) {
        clearInterval(loop);
        loop = null;
        settle();
      }
    }
  }
  let motionAsked = false;
  function askMotion() {
    if (motionAsked) return;
    motionAsked = true;
    const DME = window.DeviceMotionEvent;
    if (!DME) return;
    const listen = () => window.addEventListener('devicemotion', onMotion);
    // iPhone asks once; Chrome answers »granted« or »prompt« and still sends motion – only »denied« means no.
    if (typeof DME.requestPermission === 'function') DME.requestPermission().then((r) => r !== 'denied' && listen()).catch(listen);
    else listen();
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

  // Shaking the phone works after the first tap anywhere (iPhone asks for motion only after a tap).
  document.addEventListener('click', askMotion, { once: true });
  document.addEventListener('touchend', askMotion, { once: true });
  shakeBtn.addEventListener('click', shakeOnce);
  liftBtn.addEventListener('click', () => {
    phase = 'lifted';
    board.classList.remove('peek');
    board.classList.add('lifted');
    status.replaceChildren(el('strong', {}, `${dice[0]} og ${dice[1]} – ${label(value(dice))}`), '. Ryst for at gå videre.');
    seen.textContent = status.textContent;
    render();
  });
  soundBtn.addEventListener('click', () => {
    soundOn = !soundOn;
    localStorage.setItem(SOUND_KEY, soundOn ? 'on' : 'off');
    paintSound();
    if (soundOn) clack(audio(), audio().currentTime + 0.01);
  });

  const rules = el('details', { class: 'card mj-rules' },
    el('summary', {}, 'Sådan spiller man Mejer'),
    el('p', {}, 'Ryst, kig i skjul, og sig et bud højt, der er højere end det forrige – sandt eller løgn. Send telefonen videre. Den næste løfter, hvis de tror, du lyver; ellers tror de på det, ryster selv og skal melde højere.'),
    el('p', {}, 'Løfter man, og buddet passer, taber den, der løftede. Er det løgn, taber den, der meldte.'),
    el('p', {}, el('strong', {}, 'Højest først: '), 'Mejer (2-1), Lille Mejer (3-1), par seksere … par enere, derefter 65, 64, 63, 62, 61, 54 … 32. Højeste terning læses først. Mejer kan ikke slås.'));

  app.replaceChildren(
    el('nav', { class: 'topbar' }, el('a', { href: '../', class: 'back' }, '← Festivalsommer'), soundBtn),
    el('header', { class: 'mj-head' }, el('h1', {}, 'Mejer'), el('p', { class: 'muted' }, 'Raflebæger – ryst telefonen eller tryk »Ryst«')),
    board, status, seen, el('div', { class: 'mj-row' }, shakeBtn, peekBtn, liftBtn), rules);
  paintSound();
  render();
}

main();
