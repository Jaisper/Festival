// Shared plans (spec 005, revision 1): a plan travels as a link – initials, festival, year and artist ids in the
// URL fragment (#plan=…), which never reaches a server. Friends' plans are kept only in this browser and shown as
// coloured initials on the cards. No DOM here, so it can be tested in Node. Knows no festival by name.
import { contrast } from './colors.js';

export const MAX_IDS = 400;
export const meKey = 'plan:initials';
export const friendsKey = (festivalId, year) => `friends:${festivalId}:${year}`;

// Distinct inks for friends, in the order they are added.
export const PALETTE = ['#2fbf71', '#ff5d5d', '#4dabf7', '#ffd43b', '#c77dff', '#ff922b', '#20c9b0', '#f06595'];

export const cleanInitials = (s) => String(s ?? '').toUpperCase().replace(/[^A-ZÆØÅÄÖÜ0-9]/g, '').slice(0, 3);

const toB64 = (text) => {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64 = (b64) => {
  const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

export function encodePlan({ initials, festivalId, year, artistIds }) {
  return toB64(JSON.stringify({ v: 1, n: cleanInitials(initials), f: festivalId, y: year, a: [...new Set(artistIds)].slice(0, MAX_IDS) }));
}

// The plan in a link, or null. Only for this festival and year, only ids on its lineup (constitution II).
export function decodePlan(data, ctx) {
  let p;
  try {
    p = JSON.parse(fromB64(String(data ?? '')));
  } catch {
    return null;
  }
  return checkPlan(p, ctx);
}

function checkPlan(p, { festivalId, year, lineup }) {
  const initials = cleanInitials(p?.n);
  if (p?.v !== 1 || !initials || p.f !== festivalId || p.y !== year || !Array.isArray(p.a)) return null;
  const known = new Set(lineup.artists.map((a) => a.id));
  const artistIds = [...new Set(p.a.filter((id) => typeof id === 'string' && known.has(id)))].slice(0, MAX_IDS);
  return { initials, artistIds };
}

// A plan as a file (spec 005 rev. 2): the same fields as the link, readable JSON, plus the link itself so the file
// also works for someone without this app's import (they can open the link).
export const PLAN_FILE_TYPE = 'festivalsommer-plan';
export function planFile({ initials, festivalId, year, artistIds, link }) {
  const data = JSON.parse(fromB64(encodePlan({ initials, festivalId, year, artistIds })));
  return { type: PLAN_FILE_TYPE, ...data, ...(link ? { link } : {}) };
}
export const planFileName = ({ initials, festivalId, year }) => `plan-${cleanInitials(initials) || 'x'}-${festivalId}-${year}.json`;

// An imported file: our JSON, or any text with a plan link in it (#plan=…). Null if it is neither, or for another
// festival or year.
export function readPlanText(text, ctx) {
  const raw = String(text ?? '').trim();
  try {
    const p = JSON.parse(raw);
    if (p && typeof p === 'object' && p.v === 1) return checkPlan(p, ctx);
  } catch { /* not JSON – look for a link */ }
  const m = /#plan=([\w-]+)/.exec(raw);
  return m ? decodePlan(m[1], ctx) : null;
}

export const planFromHash = (hash) => /^#plan=([\w-]+)$/.exec(hash ?? '')?.[1] ?? null;

// Friends: { [initials]: { color, artistIds, added } }. A new link from the same initials replaces the old plan
// and keeps its colour; a new friend gets the first colour no one has.
export function addFriend(friends, { initials, artistIds }, today) {
  const used = new Set(Object.entries(friends).filter(([k]) => k !== initials).map(([, f]) => f.color));
  const color = friends[initials]?.color ?? PALETTE.find((c) => !used.has(c)) ?? PALETTE[Object.keys(friends).length % PALETTE.length];
  return { ...friends, [initials]: { color, artistIds, added: today } };
}

// Text on a friend's ink: black or white, whichever reads (≥ 4.5:1 on every colour in the palette).
export const inkOn = (color) => (contrast('#000000', color) >= contrast('#ffffff', color) ? '#000000' : '#ffffff');
