// Mejer – the old Danish bluffing dice game (spec 016). No DOM, tested in Node.
// Order, highest first: Mejer (2-1), Lille Mejer (3-1), pairs 6…1, then the rest read with the highest die first (65 … 32).
export const MEJER = 21;
export const LILLE_MEJER = 31;
const PAIRS = [66, 55, 44, 33, 22, 11];
const REST = [65, 64, 63, 62, 61, 54, 53, 52, 51, 43, 42, 41, 32];
export const ORDER = [MEJER, LILLE_MEJER, ...PAIRS, ...REST]; // highest first

// A fair die from crypto.getRandomValues (or any function returning 0 ≤ x < 1, for tests).
export function die(rand = cryptoRandom) {
  return 1 + Math.floor(rand() * 6);
}
function cryptoRandom() {
  const a = new Uint32Array(1);
  globalThis.crypto.getRandomValues(a);
  return a[0] / 2 ** 32;
}
export const roll = (rand) => [die(rand), die(rand)];

// [a, b] → the throw's value: 21 and 31 are read low-high (Mejer, Lille Mejer), everything else highest first.
export function value([a, b]) {
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  if (hi === 2 && lo === 1) return MEJER;
  if (hi === 3 && lo === 1) return LILLE_MEJER;
  return hi * 10 + lo;
}

// Higher is better.
export const rank = (v) => ORDER.length - ORDER.indexOf(v);
export const beats = (a, b) => rank(a) > rank(b);

const WORDS = ['', 'enere', 'toere', 'treere', 'firere', 'femmere', 'seksere'];
export function label(v) {
  if (v === MEJER) return 'Mejer';
  if (v === LILLE_MEJER) return 'Lille Mejer';
  if (v % 11 === 0) return `Par ${WORDS[v / 11]}`;
  return String(v);
}

// The bids that beat the last one (all, at the start of a round), lowest first.
export function bidsAbove(last = null) {
  const all = [...ORDER].reverse();
  return last == null ? all : all.filter((v) => beats(v, last));
}

// Lifting the cup: did the player who melded `bid` have at least that? true = it holds, false = a lie.
export const verdict = (actual, bid) => !beats(bid, actual);
