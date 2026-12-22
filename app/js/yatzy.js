// Yatzy – the Scandinavian rules (spec 017): five dice, three throws, 15 rows and a bonus. No DOM, tested in Node.
export const MAX_PLAYERS = 6;
export const DICE = 5;
export const THROWS = 3;
export const BONUS_AT = 63;
export const BONUS = 50;

const counts = (dice) => {
  const c = [0, 0, 0, 0, 0, 0, 0];
  for (const d of dice) c[d]++;
  return c;
};
const sum = (dice) => dice.reduce((a, b) => a + b, 0);
// The highest face with at least n of a kind (0 if none).
const nOfAKind = (c, n, except = 0) => { for (let f = 6; f >= 1; f--) if (f !== except && c[f] >= n) return f; return 0; };
const upper = (face) => (dice) => counts(dice)[face] * face;

export const ROWS = [
  { id: 'ones', label: 'Enere', upper: true, score: upper(1) },
  { id: 'twos', label: 'Toere', upper: true, score: upper(2) },
  { id: 'threes', label: 'Treere', upper: true, score: upper(3) },
  { id: 'fours', label: 'Firere', upper: true, score: upper(4) },
  { id: 'fives', label: 'Femmere', upper: true, score: upper(5) },
  { id: 'sixes', label: 'Seksere', upper: true, score: upper(6) },
  { id: 'pair', label: '1 par', score: (d) => nOfAKind(counts(d), 2) * 2 },
  { id: 'twoPairs', label: '2 par', score: (d) => {
    const c = counts(d);
    const a = nOfAKind(c, 2);
    const b = a && nOfAKind(c, 2, a);
    return a && b ? (a + b) * 2 : 0;
  } },
  { id: 'three', label: '3 ens', score: (d) => nOfAKind(counts(d), 3) * 3 },
  { id: 'four', label: '4 ens', score: (d) => nOfAKind(counts(d), 4) * 4 },
  { id: 'small', label: 'Lille straight', hint: '1-2-3-4-5', score: (d) => ([1, 2, 3, 4, 5].every((f) => d.includes(f)) ? 15 : 0) },
  { id: 'large', label: 'Stor straight', hint: '2-3-4-5-6', score: (d) => ([2, 3, 4, 5, 6].every((f) => d.includes(f)) ? 20 : 0) },
  { id: 'house', label: 'Hus', hint: '3 + 2 ens', score: (d) => {
    const c = counts(d);
    const three = nOfAKind(c, 3);
    const two = three && nOfAKind(c, 2, three);
    return three && two ? sum(d) : 0;
  } },
  { id: 'chance', label: 'Chance', score: sum },
  { id: 'yatzy', label: 'Yatzy', hint: '5 ens', score: (d) => (nOfAKind(counts(d), 5) ? 50 : 0) },
];
export const UPPER = ROWS.filter((r) => r.upper);
export const row = (id) => ROWS.find((r) => r.id === id);

// sheet = { rowId: points } for one player (missing = not yet written).
export const upperSum = (sheet) => UPPER.reduce((a, r) => a + (sheet[r.id] ?? 0), 0);
export const bonus = (sheet) => (upperSum(sheet) >= BONUS_AT ? BONUS : 0);
export const total = (sheet) => ROWS.reduce((a, r) => a + (sheet[r.id] ?? 0), 0) + bonus(sheet);
export const filled = (sheet) => ROWS.every((r) => sheet[r.id] != null);
// How far the upper section is from the bonus target if every remaining upper row got 3 of its face ("på plads").
export const par = (sheet) => UPPER.reduce((a, r, i) => a + (sheet[r.id] != null ? sheet[r.id] - 3 * (i + 1) : 0), 0);

// Players → those with the highest total (a tie gives several).
export function winners(players) {
  const best = Math.max(...players.map((p) => total(p.sheet)));
  return players.filter((p) => total(p.sheet) === best);
}

// Initials: letters and digits only, 1–3, upper case.
export const initials = (s) => String(s ?? '').normalize('NFC').replace(/[^\p{L}\p{N}]/gu, '').slice(0, 3).toUpperCase();
