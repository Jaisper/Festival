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

// ---- My plan with countdown (spec 013) ----
// Times in the program are the festival's local clock (site.json timeZone); the countdown runs against the phone's
// clock, whatever zone the phone is in. 01:00 on »Friday« is the night to Saturday (NIGHT_UNTIL).

// The zone's offset from UTC in minutes at a given moment (DST included), via Intl – no time zone data of our own.
export function offsetAt(ms, timeZone) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
    .formatToParts(new Date(ms)).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(name);
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0)) : 0;
}

// A festival day's date + a clock time → milliseconds since 1970 (UTC).
export function instant(date, time, timeZone) {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const local = Date.UTC(y, mo - 1, d + (h < NIGHT_UNTIL ? 1 : 0), h, mi);
  const first = local - offsetAt(local, timeZone) * 60000;
  return local - offsetAt(first, timeZone) * 60000; // second pass: right across a DST change
}

// The plan's performances, day by day: timed ones by start, then those without a time; and those without a day.
export function myPlan(program, planned) {
  const days = program.days.map((day) => {
    const mine = day.items.filter((i) => planned.has(i.id));
    return { ...day, timed: mine.filter((i) => i.start).sort(byTime), untimed: mine.filter((i) => !i.start).sort(byName) };
  }).filter((d) => d.timed.length || d.untimed.length);
  return { days, undated: program.undated.filter((i) => planned.has(i.id)) };
}

// Timed performances in the plan as moments: [{ item, day, start, end }] sorted by start.
export function planSlots(program, planned, timeZone) {
  return program.days.flatMap((day) => (day.date ? day.items
    .filter((i) => planned.has(i.id) && i.start)
    .map((i) => {
      const start = instant(day.date, i.start, timeZone);
      return { item: i, day, start, end: start + i.duration * 60000 };
    }) : [])).sort((a, b) => a.start - b.start || byName(a.item, b.item));
}

// What is on now and next. edition: { start, end } (the festival's dates) for plans without times.
// → { state: 'no-times' | 'live' | 'upcoming' | 'no-more' (nothing timed left, festival not over) | 'done', live: [slot], next: [slot], at, festivalStart }
export function upNext(slots, now, { timeZone, edition }) {
  const festivalStart = edition ? instant(edition.start, '12:00', timeZone) : null;
  const festivalEnd = edition ? instant(edition.end, '23:59', timeZone) + NIGHT_UNTIL * 3600000 : null;
  if (!slots.length) return { state: festivalEnd != null && now > festivalEnd ? 'done' : 'no-times', live: [], next: [], at: null, festivalStart };
  const live = slots.filter((s) => s.start <= now && now < s.end);
  const future = slots.filter((s) => s.start > now);
  const at = future.length ? future[0].start : null;
  const next = future.filter((s) => s.start === at);
  const over = festivalEnd == null || now > festivalEnd;
  return { state: live.length ? 'live' : next.length ? 'upcoming' : over ? 'done' : 'no-more', live, next, at, festivalStart };
}

// Performances in the plan that play at the same time: id → [names of the others].
export function overlaps(slots) {
  const out = new Map();
  for (const a of slots) for (const b of slots) {
    if (a === b || !(a.start < b.end && b.start < a.end)) continue;
    out.set(a.item.id, [...(out.get(a.item.id) ?? []), b.item.name]);
  }
  return out;
}

// »om 2 t 14 min«, »om 14 min«, »om 3 dage«, »starter nu«.
export function countdownText(ms) {
  if (ms < 60000) return 'starter nu';
  const min = Math.ceil(ms / 60000);
  if (min < 60) return `om ${min} min`;
  if (min < 48 * 60) {
    const h = Math.floor(min / 60), m = min % 60;
    return `om ${h} t${m ? ` ${m} min` : ''}`;
  }
  const d = Math.floor(min / 1440);
  return `om ${d} ${d === 1 ? 'dag' : 'dage'}`;
}

export const endClock = (item) => (item.start ? clock(minutes(item.start) + item.duration) : null);

// All timed performances as moments (spec 014): [{ item, day, start, end }] sorted by start.
export const allSlots = (program, timeZone) => planSlots(program, { has: () => true }, timeZone);

// »Nu på scenerne« (spec 014): per stage, what is on now and what starts next within `horizon` minutes, in the
// festival's stage order; stages with neither are left out. Performances without a stage share one entry (stage null).
export function stagesNow(slots, now, { horizon = 180 } = {}) {
  const until = now + horizon * 60000;
  const byStage = new Map();
  for (const s of slots) {
    const key = s.item.stage?.id ?? '';
    if (!byStage.has(key)) byStage.set(key, { stage: s.item.stage, live: [], next: [] });
    const e = byStage.get(key);
    if (s.start <= now && now < s.end) e.live.push(s);
    else if (s.start > now && s.start <= until) e.next.push(s);
  }
  return [...byStage.values()]
    .map((e) => {
      const at = e.next.length ? Math.min(...e.next.map((s) => s.start)) : null;
      return { stage: e.stage, live: e.live, next: e.next.filter((s) => s.start === at), at };
    })
    .filter((e) => e.live.length || e.next.length)
    .sort((a, b) => (a.stage ? a.stage.order : Infinity) - (b.stage ? b.stage.order : Infinity));
}

// Days as pages (spec 021).
// The day to open on: today if it is a festival day, else the first.
export function todayIndex(dates, timeZone = 'Europe/Copenhagen', now = new Date()) {
  // Before 06:00 it is still the night of the day before (as in the plan, NIGHT_UNTIL).
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone }).format(new Date(now.getTime() - NIGHT_UNTIL * 3600000)); // YYYY-MM-DD
  const i = dates.indexOf(today);
  return i < 0 ? 0 : i;
}

// »Ons 23/6« – short tab text for a day.
export function tabLabel(label, iso) {
  const short = String(label).slice(0, 3);
  if (!iso) return label;
  const [, m, d] = iso.split('-').map(Number);
  return `${short} ${d}/${m}`;
}
