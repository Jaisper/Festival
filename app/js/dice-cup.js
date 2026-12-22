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
// A dark, stitched leather cup with an embossed knotwork band – drawn here, no image files.
export const CUP_SVG = `
<svg viewBox="0 0 200 230" aria-hidden="true">
  <defs>
    <linearGradient id="lth" x1="0" x2="1">
      <stop offset="0" stop-color="#1a0b05"/><stop offset=".14" stop-color="#3e1f12"/><stop offset=".34" stop-color="#6d3c25"/>
      <stop offset=".44" stop-color="#9a6346"/><stop offset=".52" stop-color="#7a462c"/><stop offset=".78" stop-color="#432213"/><stop offset="1" stop-color="#140703"/>
    </linearGradient>
    <linearGradient id="lthV" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset=".2" stop-color="#000" stop-opacity="0"/>
      <stop offset=".85" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/>
    </linearGradient>
    <radialGradient id="base" cx=".42" cy=".35" r=".75"><stop offset="0" stop-color="#7a4529"/><stop offset=".7" stop-color="#3d1d10"/><stop offset="1" stop-color="#1c0b05"/></radialGradient>
    <filter id="grain2" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="1.2 .6" numOctaves="3" seed="4"/>
      <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .5 -.12"/><feComposite in2="SourceGraphic" operator="in"/></filter>
    <filter id="emboss" x="-5%" y="-10%" width="110%" height="120%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="1.1" result="b"/>
      <feSpecularLighting in="b" surfaceScale="3" specularConstant=".38" specularExponent="22" lighting-color="#d9a079" result="s"><feDistantLight azimuth="235" elevation="38"/></feSpecularLighting>
      <feComposite in="s" in2="SourceAlpha" operator="in" result="sl"/>
      <feOffset in="SourceAlpha" dx=".8" dy="1.6" result="o"/><feGaussianBlur in="o" stdDeviation=".8" result="ob"/>
      <feFlood flood-color="#0d0502" flood-opacity=".85"/><feComposite in2="ob" operator="in" result="sh"/>
      <feMerge><feMergeNode in="sh"/><feMergeNode in="SourceGraphic"/><feMergeNode in="sl"/></feMerge>
    </filter>
    <filter id="cupshadow" x="-20%" y="-80%" width="140%" height="260%"><feGaussianBlur stdDeviation="5"/></filter>
    <clipPath id="cupclip"><path d="M30 30 L170 30 L178 206 A78 13 0 0 1 22 206Z"/></clipPath>
  </defs>
  <!-- soft shadow under the mouth (instead of a CSS filter) -->
  <ellipse cx="100" cy="214" rx="88" ry="12" fill="#000" opacity=".45" filter="url(#cupshadow)"/>
  <!-- body: slightly wider at the mouth (bottom) -->
  <path d="M30 30 L170 30 L178 206 A78 13 0 0 1 22 206Z" fill="url(#lth)"/>
  <path d="M30 30 L170 30 L178 206 A78 13 0 0 1 22 206Z" fill="#fff" filter="url(#grain2)" opacity=".45"/>
  <g clip-path="url(#cupclip)">
    <!-- embossed knotwork band -->
    <g filter="url(#emboss)" fill="none" stroke-linecap="round">
      <g stroke="#160803" stroke-width="15">
        <path d="M14 98 C55 70 80 158 112 136 S160 82 190 104"/>
        <path d="M14 150 C50 170 78 92 108 100 S158 160 190 140"/>
        <path d="M60 118 C70 96 92 90 104 118 C116 146 138 140 146 118"/>
      </g>
      <g stroke="#5a301c" stroke-width="11">
        <path d="M14 98 C55 70 80 158 112 136 S160 82 190 104"/>
        <path d="M14 150 C50 170 78 92 108 100 S158 160 190 140"/>
        <path d="M60 118 C70 96 92 90 104 118 C116 146 138 140 146 118"/>
      </g>
      <g stroke="#1e0c05" stroke-width="7" stroke-dasharray="1.6 3.2">
        <path d="M14 98 C55 70 80 158 112 136 S160 82 190 104"/>
        <path d="M14 150 C50 170 78 92 108 100 S158 160 190 140"/>
      </g>
      <path d="M60 118 C70 96 92 90 104 118 C116 146 138 140 146 118" stroke="#2a1309" stroke-width="1.4" stroke-dasharray="4 2"/>
      <!-- over-under: redraw ribbon A over B at the right crossing -->
      <path d="M128 124 C140 112 150 100 162 95" stroke="#160803" stroke-width="15"/>
      <path d="M128 124 C140 112 150 100 162 95" stroke="#5a301c" stroke-width="11"/>
      <path d="M128 124 C140 112 150 100 162 95" stroke="#1e0c05" stroke-width="7" stroke-dasharray="1.6 3.2"/>
      <!-- beast head at the left end -->
      <path d="M22 132 q-8 -14 6 -22 q14 -6 18 8 q2 10 -8 14 q-10 4 -16 0z" fill="#4e2816" stroke="#160803" stroke-width="1.4"/>
      <circle cx="32" cy="120" r="2.6" fill="#1a0a04"/>
    </g>
    <path d="M30 30 L170 30 L178 206 A78 13 0 0 1 22 206Z" fill="url(#lthV)"/>
    <!-- sheen -->
    <path d="M70 44 Q64 120 66 200" stroke="#ffe2c8" stroke-width="10" opacity=".09" fill="none" stroke-linecap="round"/>
    <path d="M82 46 Q78 120 80 200" stroke="#ffe2c8" stroke-width="3" opacity=".12" fill="none" stroke-linecap="round"/>
  </g>
  <!-- braided stitching: top and mouth -->
  <g fill="none" stroke-linecap="round">
    <path d="M31 40 A69 10 0 0 0 169 40" stroke="#120602" stroke-width="5" stroke-dasharray="3.2 1.6"/>
    <path d="M31 40 A69 10 0 0 0 169 40" stroke="#5c3320" stroke-width="2.4" stroke-dasharray="2 2.8"/>
    <path d="M24 194 A76 12.5 0 0 0 176 194" stroke="#120602" stroke-width="5" stroke-dasharray="3.2 1.6"/>
    <path d="M24 194 A76 12.5 0 0 0 176 194" stroke="#5c3320" stroke-width="2.4" stroke-dasharray="2 2.8"/>
  </g>
  <!-- closed base (the cup stands mouth-down) -->
  <ellipse cx="100" cy="30" rx="70" ry="11" fill="url(#base)" stroke="#120602" stroke-width="1.6"/>
  <ellipse cx="100" cy="30" rx="62" ry="8" fill="none" stroke="#120602" stroke-width="2.6" stroke-dasharray="2.4 1.8" opacity=".85"/>
  <!-- rolled rim at the mouth -->
  <path d="M22 206 A78 13 0 0 0 178 206 L178 210 A78 13 0 0 1 22 210Z" fill="#1e0d06"/>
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
