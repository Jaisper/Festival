// Snyd – the Danish liar's dice (spec 018), standard rules: everyone starts with 4 dice, ones are jokers, and the loser
// of a call loses one die. Bids are said out loud; the app shakes, hides and – when someone calls »Snyd!« – counts.
// No DOM, tested in Node.
export const START_DICE = 4;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const FACES = [2, 3, 4, 5, 6]; // a bid is on 2–6; ones count as jokers for every face

// How many dice on the table show `face`, ones included as jokers.
export const count = (dice, face) => dice.filter((d) => d === face || d === 1).length;
export const matches = (d, face) => d === face || d === 1;

// Resolve a call: the bid was »n × face« by `bidder`, `caller` said »Snyd!«. Returns the real count, whether the bid
// held, and who loses a die.
export function resolve(players, { n, face, bidder, caller }) {
  const all = players.flatMap((p) => p.dice);
  const actual = count(all, face);
  const holds = actual >= n;
  return { actual, holds, loser: holds ? caller : bidder };
}

// After a call: the loser loses one die; with none left they are out.
export function loseDie(players, loser) {
  return players.map((p) => (p.name === loser ? { ...p, left: Math.max(0, p.left - 1) } : p));
}
export const active = (players) => players.filter((p) => p.left > 0);
export const winner = (players) => (active(players).length === 1 ? active(players)[0] : null);
export const onTable = (players) => active(players).reduce((a, p) => a + p.left, 0);

// »5 × 4'ere« – a bid in words.
const WORDS = { 2: "2'ere", 3: "3'ere", 4: "4'ere", 5: "5'ere", 6: "6'ere" };
export const bidLabel = ({ n, face }) => `${n} × ${WORDS[face]}`;
