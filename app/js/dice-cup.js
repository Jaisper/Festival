// The dice cup shared by the games (Mejer, spec 016; Yatzy, spec 017): a leather cup drawn in SVG, dice faces, and the
// sound of dice in leather and the thud of the cup on the board – made on the phone with Web Audio, no files.
import { el } from './core.js';

const SOUND_KEY = 'dice:sound';
export const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- Sound: dice rattling in a leather cup, and the thud when it is set down ----------
let ctx = null;
let master = null;
let noise = null;
let soundOn = (localStorage.getItem(SOUND_KEY) ?? localStorage.getItem('mejer:sound')) !== 'off';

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
export function rattle(seconds) {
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
export function thud() {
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
export const CUP_SVG = `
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
export function dieNode() {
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

// »Lyd til/fra« – remembered on this phone for all the games.
export function soundButton() {
  const btn = el('button', { class: 'btn btn-small btn-ghost mj-sound', type: 'button' });
  const paint = () => {
    btn.textContent = soundOn ? '🔊 Lyd til' : '🔇 Lyd fra';
    btn.setAttribute('aria-pressed', String(soundOn));
  };
  btn.addEventListener('click', () => {
    soundOn = !soundOn;
    localStorage.setItem(SOUND_KEY, soundOn ? 'on' : 'off');
    paint();
    const c = audio();
    if (c) clack(c, c.currentTime + 0.01);
  });
  paint();
  return btn;
}
