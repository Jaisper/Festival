# Plan – 015 Vejret de næste timer

## Constitution Check (1.4.0)
- **I** Sted, koordinater og DMI-link ligger i `festivals/<id>/config.json` (`weather`). ✔
- **II** Kun prognosens egne tal; uden svar vises intet (ingen gæt). ✔
- **III** Appen læser stadig statiske filer; vejret er et ekstra, valgfrit opslag fra telefonen til en offentlig
  vejrtjeneste (som AI-anbefalingerne til Groq) – intet om brugeren. ✔ (nævnes for ejeren)
- **IV** Kun festivalens koordinater sendes; intet gemmes ud over et 30-min-svar i `localStorage`. ✔
- **V** Ingen tredjepartsscripts – kun et `fetch` af JSON. ✔
- **VI** Temaets farver; kontrast som resten. ✔
- **VIII** Offline: sidste svar (< 6 t), ellers skjult. ✔
- **IX** Vejrkoder → ikon/tekst og 6-timers-oversigten testes i Node med et fast svar. ✔

## Design
- `app/js/weather.js` (uden DOM): `forecastUrl(weather, timeZone)`, `describe(code, isDay)` → `{ icon, text }`,
  `summary(data)` → `{ icon, label, temp, outlook }`.
- `app/js/weather-chip.js`: henter (cache 30 min, reserve 6 t), tegner feltet i hovedet.
- `festival.js`: feltet under undertitlen, når festivalen har `weather`.
- Schema: `weather { lat, lon, place, dmiUrl, source }`. SW: nye filer, VERSION op.
