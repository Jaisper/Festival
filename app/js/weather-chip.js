// The weather chip under a festival's name (spec 015): icon, temperature now and the next hours – a link to DMI's
// local forecast. Fetched from the phone when the page opens (only the festival's coordinates are sent), kept for
// 30 minutes; offline the last answer is shown if it is less than 6 hours old, else nothing. The page never waits.
import { el } from './core.js';
import { forecastUrl, summary } from './weather.js';

const FRESH = 30 * 60000;
const KEEP = 6 * 3600000;
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

function ago(ms) {
  const min = Math.round(ms / 60000);
  return min < 60 ? `for ${min} min siden` : `for ${Math.round(min / 60)} t siden`;
}

export function weatherChip(festival, { timeZone, now = () => Date.now(), fetchJson = (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status)))) } = {}) {
  const w = festival.weather;
  const node = el('p', { class: 'weather', hidden: true });
  if (!w) return node;
  const key = `weather:${festival.id}`;

  function draw(data, at) {
    const s = summary(data);
    if (!s) return;
    const old = now() - at > FRESH ? ` · ${ago(now() - at)}` : '';
    node.replaceChildren(
      el('a', { class: 'weather-chip', href: w.dmiUrl, target: '_blank', rel: 'noopener', title: `Vejrudsigt for ${w.place} hos DMI (DMI-prognose via Open-Meteo)` },
        el('span', { class: 'weather-icon', 'aria-hidden': 'true' }, s.icon),
        el('span', { class: 'sr-only' }, `${s.text}, `),
        el('strong', {}, `${s.temp}°`), ` ${w.place}`,
        s.outlook ? el('span', { class: 'weather-outlook' }, ` · ${s.outlook}`) : null,
        old ? el('span', { class: 'weather-old' }, old) : null,
        el('span', { class: 'sr-only' }, ' – åbner DMI')),
      el('span', { class: 'weather-source' }, 'DMI-prognose via Open-Meteo'));
    node.hidden = false;
  }

  const cached = read(key);
  if (cached?.data && now() - cached.at < KEEP) draw(cached.data, cached.at);
  if (!cached || now() - cached.at >= FRESH) {
    fetchJson(forecastUrl(w, timeZone))
      .then((data) => { if (summary(data)) { write(key, { at: now(), data }); draw(data, now()); } })
      .catch(() => { /* offline or the service is down: keep what we have (or nothing) */ });
  }
  return node;
}
