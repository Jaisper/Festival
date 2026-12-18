// Weekly news in the app (spec 003, revision 2) without DOM: which festivals the user follows (stored only on the
// phone), what to show from an issue, and whether there is something unread. Knows no festival by name.

export const FOLLOW_KEY = 'follow';
export const SEEN_KEY = 'news:seen';

export function readFollowed(storage) {
  try {
    const ids = JSON.parse(storage.getItem(FOLLOW_KEY) ?? '[]');
    return new Set(Array.isArray(ids) ? ids.filter((x) => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function writeFollowed(storage, followed) {
  try {
    storage.setItem(FOLLOW_KEY, JSON.stringify([...followed].sort()));
  } catch {
    /* private mode */
  }
}

export function toggleFollow(storage, id) {
  const followed = readFollowed(storage);
  if (followed.has(id)) followed.delete(id);
  else followed.add(id);
  writeFollowed(storage, followed);
  return followed.has(id);
}

// Sections to show: the followed festivals' sections, or all when nothing is followed (FR-006).
export function sectionsFor(issue, followed) {
  if (!issue) return [];
  return followed.size ? issue.festivals.filter((s) => followed.has(s.festival)) : issue.festivals;
}

export function countFor(entry, followed) {
  return Object.entries(entry.counts).reduce((n, [id, c]) => n + (!followed.size || followed.has(id) ? c : 0), 0);
}

// Newest issue that has something for the user and is newer than what they have seen.
export function unread(index, followed, seen) {
  return (index?.issues ?? []).filter((e) => (!seen || e.date > seen) && countFor(e, followed) > 0);
}

const MONTHS = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december'];
export function issueTitle(date) {
  const d = new Date(`${date}T12:00:00Z`);
  // ISO week number
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const week = Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
  return `Uge ${week} · ${d.getUTCDate()}. ${MONTHS[d.getUTCMonth()]}`;
}

export const newsCount = (n) => (n === 1 ? '1 nyt navn' : `${n} nye navne`);

// Archive (FR-011): issues newest first, grouped by month ("december 2026").
export function byMonth(issues) {
  const groups = new Map();
  for (const e of [...issues].sort((a, b) => b.date.localeCompare(a.date))) {
    const [y, m] = e.date.split('-').map(Number);
    const key = `${MONTHS[m - 1]} ${y}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  return [...groups].map(([month, entries]) => ({ month, entries }));
}

// The issue the archive shows: ?dato= if it exists, else the newest.
export function pickIssue(index, date) {
  const dates = (index?.issues ?? []).map((e) => e.date);
  return dates.includes(date) ? date : dates[0] ?? null;
}

// "AI-sammenfattet fra Wikipedia (model)" → "AI-sammenfattet fra " + link "Wikipedia".
export function sourceParts(aboutSource) {
  const label = String(aboutSource ?? '').replace(/\s*\([^)]*\)\s*$/, '');
  const m = label.match(/^(.*?\bfra )(.+)$/);
  return m ? { lead: m[1], name: m[2] } : { lead: '', name: label || 'kilden' };
}
