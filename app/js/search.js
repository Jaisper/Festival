// Search across festivals (spec 009), without DOM so it can be tested in Node.
// Case, accents and punctuation do not matter. The same artist on several festivals is one result.
// Knows no festival by name (constitution I); runs in the browser only (constitution IV).

const FOLD = { æ: 'ae', ø: 'o', ß: 'ss', đ: 'd', ł: 'l', œ: 'oe' };

// A name written in capitals only, shown in ordinary type (config `plainType`): »BAD BREEDING« → »Bad Breeding«.
// Names with any small letter are left as the festival writes them, and so are short initialisms where no run of
// letters is longer than 3 (»D-A-D«, »AC/DC«, »UFO«).
export function plainName(name) {
  if (/\p{Ll}/u.test(name)) return name;
  const runs = name.match(/\p{L}+/gu) ?? [];
  if (!runs.some((r) => r.length > 3)) return name;
  return name.replace(/\p{L}+/gu, (r) => r[0] + r.slice(1).toLowerCase());
}

export function normalize(s) {
  return String(s).toLowerCase()
    .replace(/[æøßđłœ]/g, (c) => FOLD[c])
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

const compact = (s) => normalize(s).replace(/ /g, '');

// Year to search per festival: this year's edition if it has a lineup, else the newest (same rule as spec 008).
export function searchYear(festival) {
  const years = festival.lineupYears ?? [];
  if (years.includes(festival.edition.year)) return festival.edition.year;
  return years.length ? Math.max(...years) : null;
}

// lineups: Map<festivalId, lineup>
export function buildIndex(festivals, lineups) {
  const artists = new Map();
  for (const festival of festivals) {
    const lineup = lineups.get(festival.id);
    if (!lineup) continue;
    const names = new Map(lineup.artists.map((a) => [a.id, a.name]));
    const stages = new Map((lineup.stages ?? []).map((s) => [s.id, s.name]));
    const days = new Map((lineup.days ?? []).map((d) => [d.key, d.label]));
    for (const p of lineup.performances) {
      if (p.status === 'cancelled') continue;
      const name = names.get(p.artistId);
      if (!name) continue;
      const key = compact(name);
      if (!key) continue;
      if (!artists.has(key)) artists.set(key, { key, name, words: normalize(name), appearances: [] });
      artists.get(key).appearances.push({
        festival,
        year: lineup.year,
        performanceId: p.id,
        day: days.get(p.day) ?? null,
        stage: stages.get(p.stageId) ?? null,
        start: p.start ?? null,
      });
    }
  }
  for (const a of artists.values()) {
    a.appearances.sort((x, y) => x.festival.edition.start.localeCompare(y.festival.edition.start));
  }
  return {
    artists: [...artists.values()],
    festivals: festivals.map((f) => ({ festival: f, words: normalize(`${f.name} ${f.shortName} ${f.city}`) })),
  };
}

function rank(words, q, qc) {
  const c = words.replace(/ /g, '');
  if (c === qc) return 0;
  if (c.startsWith(qc)) return 1;
  if (words.split(' ').some((w) => w.startsWith(q.split(' ')[0])) && c.includes(qc)) return 2;
  if (c.includes(qc)) return 3;
  return -1;
}

export function search(index, query, limit = 25) {
  const q = normalize(query);
  const qc = q.replace(/ /g, '');
  if (qc.length < 2) return null;
  const artists = index.artists
    .map((a) => ({ a, r: rank(a.words, q, qc) }))
    .filter((x) => x.r >= 0)
    .sort((x, y) => x.r - y.r || y.a.appearances.length - x.a.appearances.length || x.a.name.localeCompare(y.a.name, 'da'))
    .slice(0, limit)
    .map((x) => x.a);
  const festivals = index.festivals.filter((f) => f.words.replace(/ /g, '').includes(qc) || f.words.split(' ').some((w) => w.startsWith(q))).map((f) => f.festival);
  return { artists, festivals };
}

export function appearanceLabel(ap) {
  const parts = [ap.festival.shortName];
  if (ap.year !== ap.festival.edition.year) parts[0] += ` ${ap.year}`;
  const when = [ap.day, ap.start, ap.stage].filter(Boolean).join(' · ');
  return when ? `${parts[0]} – ${when}` : parts[0];
}

export const appearanceHref = (ap) => `${ap.festival.path}?year=${ap.year}#${encodeURIComponent(ap.performanceId)}`;
