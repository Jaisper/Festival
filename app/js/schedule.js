// Program logic without DOM (spec 008): days, stages, sorting, timeline slots and the shareable plan text.
// `day` is the festival day: 01:00 on Friday is Friday night and sorts after 23:59 (as in the old single-festival apps).
// Knows no festival by name (constitution I).

export const SLOT = 15; // minutes per timeline row
export const DEFAULT_DURATION = 60;
const NIGHT_UNTIL = 6; // 00:00–05:59 belongs to the festival day before midnight

export function minutes(time) {
  const [h, m] = time.split(':').map(Number);
  return (h < NIGHT_UNTIL ? h + 24 : h) * 60 + m;
}

export const clock = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

const sortName = (name) => name.replace(/^[()0-9\s]+/, '') || name;
const byName = (a, b) => sortName(a.name).localeCompare(sortName(b.name), 'da');
const byTime = (a, b) => (a.start && b.start ? minutes(a.start) - minutes(b.start) : a.start ? -1 : b.start ? 1 : 0) || byName(a, b);

// »?« after a name the festival's official list does not have yet (spec 010 rev. 1).
export const UNCONFIRMED = 'Ikke på festivalens officielle liste endnu – kun i programdata fra festivalens hjemmeside';

export const spotifySearch = (name) => `https://open.spotify.com/search/${encodeURIComponent(name.replace(/[()]/g, '').trim())}`;

// lineup.json → { days: [{ key, label, date, items, stages: [{ stage, items }], unstaged, timed }], undated }
export function buildProgram(lineup) {
  const artists = new Map(lineup.artists.map((a) => [a.id, a]));
  const stages = [...(lineup.stages ?? [])].sort((a, b) => a.order - b.order);
  const stageById = new Map(stages.map((s) => [s.id, s]));
  const items = lineup.performances
    .filter((p) => p.status !== 'cancelled')
    .map((p) => {
      const stage = stageById.get(p.stageId) ?? null;
      const duration = p.start && p.end ? ((minutes(p.end) - minutes(p.start) + 1440) % 1440) || DEFAULT_DURATION
        : stage?.defaultDuration ?? DEFAULT_DURATION;
      return { id: p.id, artistId: p.artistId, name: artists.get(p.artistId)?.name ?? p.artistId, url: p.url, day: p.day ?? null, start: p.start ?? null, stage, duration, unconfirmed: Boolean(p.unconfirmed) };
    });

  const dayKeys = new Set((lineup.days ?? []).map((d) => d.key));
  const days = (lineup.days ?? []).map((d) => {
    const dayItems = items.filter((i) => i.day === d.key);
    const sorted = dayItems.some((i) => i.start);
    const sort = sorted ? byTime : byName;
    return {
      ...d,
      items: dayItems,
      sortedByTime: sorted,
      timed: dayItems.filter((i) => i.start).length,
      stages: stages
        .map((stage) => ({ stage, items: dayItems.filter((i) => i.stage?.id === stage.id).sort(sort) }))
        .filter((s) => s.items.length),
      unstaged: dayItems.filter((i) => !i.stage).sort(sort),
    };
  }).filter((d) => d.items.length);

  return { days, undated: items.filter((i) => !i.day || !dayKeys.has(i.day)).sort(byName) };
}

// Timeline for one day: rows of SLOT minutes from the first start to the last end, one column per stage.
export function timeline(day) {
  const timed = day.stages.flatMap((s) => s.items).filter((i) => i.start);
  if (timed.length < 2) return null;
  const first = Math.floor(Math.min(...timed.map((i) => minutes(i.start))) / 60) * 60;
  const last = Math.max(...timed.map((i) => minutes(i.start) + i.duration));
  const stages = day.stages.filter((s) => s.items.some((i) => i.start)).map((s) => s.stage);
  return {
    start: first,
    rows: Math.ceil((last - first) / SLOT),
    stages,
    hours: Array.from({ length: Math.ceil((last - first) / 60) }, (_, n) => first + n * 60),
    items: timed
      .filter((i) => stages.includes(i.stage))
      .map((i) => ({ ...i, row: (minutes(i.start) - first) / SLOT, span: Math.max(1, Math.round(i.duration / SLOT)), column: stages.indexOf(i.stage) })),
  };
}

export const planKey = (festivalId, year) => `plan:${festivalId}:${year}`;

// Plain text for sharing: day by day, sorted by time, "tid navn (scene)".
export function planText(program, planned, title) {
  const lines = [title, ''];
  for (const day of program.days) {
    const mine = day.items.filter((i) => planned.has(i.id)).sort(byTime);
    if (!mine.length) continue;
    lines.push(`${day.label}${day.date ? ` ${formatDate(day.date)}` : ''}`);
    for (const i of mine) lines.push(`  ${i.start ?? '--:--'} ${i.name}${i.stage ? ` (${i.stage.name})` : ''}`);
    lines.push('');
  }
  const later = program.undated.filter((i) => planned.has(i.id));
  if (later.length) {
    lines.push('Dag annonceres senere');
    for (const i of later) lines.push(`  ${i.name}`);
    lines.push('');
  }
  return lines.join('\n').trim();
}

const MONTHS = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december'];
export function formatDate(iso) {
  const [, m, d] = iso.split('-').map(Number);
  return `${d}. ${MONTHS[m - 1]}`;
}
