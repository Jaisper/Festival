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

export function festivalDay(edition, token) {
  const idx = weekdayIndex(token);
  if (idx < 0 || !edition?.start || !edition?.end) return null;
  const dates = [];
  for (let d = new Date(`${edition.start}T12:00:00Z`); d <= new Date(`${edition.end}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    if (d.getUTCDay() === idx) dates.push(d.toISOString().slice(0, 10));
  }
  return dates.length === 1 ? { key: WEEKDAYS[idx].key, label: WEEKDAYS[idx].label, date: dates[0] } : null;
}
