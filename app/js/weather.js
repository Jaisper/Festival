// The weather in the next hours (spec 015) – no DOM, tested in Node. The forecast is DMI's own model (HARMONIE,
// »dmi_seamless«) through Open-Meteo: free, no key, CC BY 4.0. Only the festival's coordinates are sent.
export const HOURS = 6;
export const WET_MM = 0.2; // an hour with at least this much rain or snow counts as wet

export function forecastUrl({ lat, lon }, timeZone = 'Europe/Copenhagen') {
  const q = new URLSearchParams({
    latitude: lat.toFixed(4), longitude: lon.toFixed(4), current: 'temperature_2m,weather_code,is_day',
    hourly: 'precipitation,weather_code', forecast_hours: String(HOURS + 1), models: 'dmi_seamless', timezone: timeZone,
  });
  return `https://api.open-meteo.com/v1/forecast?${q}`;
}

// WMO weather codes → icon and Danish text.
export function describe(code, isDay = true) {
  if (code === 0) return isDay ? { icon: '☀️', text: 'Klart' } : { icon: '🌙', text: 'Klart' };
  if (code === 1 || code === 2) return isDay ? { icon: '🌤️', text: 'Delvist skyet' } : { icon: '🌙', text: 'Delvist skyet' };
  if (code === 3) return { icon: '☁️', text: 'Overskyet' };
  if (code === 45 || code === 48) return { icon: '🌫️', text: 'Tåge' };
  if (code >= 51 && code <= 57) return { icon: '🌦️', text: 'Støvregn' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { icon: '🌧️', text: code >= 80 ? 'Byger' : 'Regn' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { icon: '🌨️', text: 'Sne' };
  if (code >= 95) return { icon: '⛈️', text: 'Torden' };
  return { icon: '🌡️', text: 'Vejr' };
}

const snowy = (code) => (code >= 71 && code <= 77) || code === 85 || code === 86;

// Open-Meteo answer → { icon, text, temp, outlook } for the chip. outlook covers the next HOURS hours.
export function summary(data) {
  const cur = data?.current;
  if (!cur || typeof cur.temperature_2m !== 'number') return null;
  const { icon, text } = describe(cur.weather_code, cur.is_day !== 0);
  const h = data.hourly ?? {};
  const now = cur.time.slice(0, 13); // the current hour, local time (YYYY-MM-DDTHH)
  const hours = (h.time ?? []).map((t, i) => ({ t, mm: h.precipitation?.[i] ?? 0, code: h.weather_code?.[i] }))
    .filter((x) => x.t.slice(0, 13) >= now).slice(0, HOURS);
  const wet = hours.find((x) => x.mm >= WET_MM);
  const word = wet && snowy(wet.code) ? 'Sne' : 'Regn';
  const outlook = !hours.length ? null
    : !wet ? `Tørt de næste ${hours.length} t`
      : wet.t.slice(0, 13) === now ? `${word} nu`
        : `${word} fra kl. ${wet.t.slice(11, 13)}`;
  return { icon, text, temp: Math.round(cur.temperature_2m), outlook };
}
