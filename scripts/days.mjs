// Festival days from weekday labels on program pages ("Ons", "Fredag", "Fri") – generic, no festival names
// (constitution I). A weekday becomes a date only if it occurs exactly once in the festival's own dates
// (edition.start–end); otherwise it is ambiguous and left out (constitution II: never guess).

export const WEEKDAYS = [ // index = Date#getUTCDay()
  { key: 'son', label: 'Søndag', words: ['søn', 'søndag', 'sun', 'sunday'] },
  { key: 'man', label: 'Mandag', words: ['man', 'mandag', 'mon', 'monday'] },
  { key: 'tir', label: 'Tirsdag', words: ['tir', 'tirsdag', 'tue', 'tues', 'tuesday'] },
  { key: 'ons', label: 'Onsdag', words: ['ons', 'onsdag', 'wed', 'wednesday'] },
  { key: 'tor', label: 'Torsdag', words: ['tor', 'torsdag', 'thu', 'thur', 'thurs', 'thursday'] },
  { key: 'fre', label: 'Fredag', words: ['fre', 'fredag', 'fri', 'friday'] },
  { key: 'lor', label: 'Lørdag', words: ['lør', 'lørdag', 'sat', 'saturday'] },
];

export function weekdayIndex(token) {
  const t = String(token ?? '').toLowerCase().replace(/\.$/, '').trim();
  return WEEKDAYS.findIndex((d) => d.words.includes(t));
}

function editionDates(edition) {
  const dates = [];
  for (let d = new Date(`${edition.start}T12:00:00Z`); d <= new Date(`${edition.end}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

// A day from a date the source gives itself ("2027-08-04"): kept only inside the festival's dates. The key is the
// weekday, with the day of the month added when that weekday occurs more than once (fx two Sundays).
function dayFromDate(edition, date) {
  const dates = editionDates(edition);
  if (!dates.includes(date)) return null;
  const idx = new Date(`${date}T12:00:00Z`).getUTCDay();
  const same = dates.filter((d) => new Date(`${d}T12:00:00Z`).getUTCDay() === idx);
  const { key, label } = WEEKDAYS[idx];
  const dom = Number(date.slice(8, 10));
  const month = Number(date.slice(5, 7));
  return same.length === 1 ? { key, label, date } : { key: `${key}_${dom}`, label: `${label} ${dom}/${month}`, date };
}

export function festivalDay(edition, token) {
  if (!edition?.start || !edition?.end) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(token ?? ''))) return dayFromDate(edition, token);
  const idx = weekdayIndex(token);
  if (idx < 0) return null;
  const dates = editionDates(edition).filter((d) => new Date(`${d}T12:00:00Z`).getUTCDay() === idx);
  return dates.length === 1 ? { key: WEEKDAYS[idx].key, label: WEEKDAYS[idx].label, date: dates[0] } : null;
}
