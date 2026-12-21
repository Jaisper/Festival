# Plan – 013 Vis min plan med nedtælling

## Constitution Check (1.4.0)
- **I** Ingen festivalnavne: alt generisk i `program.js`/`schedule.js`; tidszonen står i `site.json`
  (`timeZone: "Europe/Copenhagen"`), ikke i koden. ✔
- **II** Ingen opfundne fakta: kun tider fra programmet; uden tider tælles kun ned til festivalens første dag. ✔
- **IV** Dataminimering: planen ligger allerede i `localStorage`; intet nyt sendes eller gemmes. ✔
- **V** Ingen tredjepartsscripts. ✔
- **VI** Baren bruger festivalens temafarver; kontrast testet som resten. ✔
- **VIII** Offline: kun data, der allerede er hentet. ✔
- **IX** Tidsberegning (nat efter midnat, tidszone, nu/næste, overlap) testes i Node. ✔

## Design
- **`app/js/schedule.js`** (uden DOM, testbar):
  - `instant(date, time, timeZone)` → millisekunder: festivaldagens dato + tid; før kl. 06 = næste kalenderdag;
    tidszonens forskydning for netop den dato via `Intl.DateTimeFormat(..., { timeZoneName: 'longOffset' })`.
  - `myPlan(program, planned)` → dage med planens koncerter (tidsatte efter tid, derefter »tid kommer senere«) og
    `undated`.
  - `upNext(program, planned, now, { timeZone, edition })` → `{ now: [...], next: [...], startsIn, state }` med
    `state` ∈ `before-times` (ingen tider endnu), `upcoming`, `live`, `done`.
  - `overlaps(items)` → par af koncerter, der spiller samtidig.
  - `countdownText(ms)` → »om 2 t 14 min« / »om 14 min« / »om 187 dage« / »starter nu«.
- **`app/js/program.js`**: knap »Vis min plan«/»Vis hele programmet« i plan-bjælken; `#min-plan` i adressen;
  Min plan-visningen genbruger kortene (`band`) og tilføjer »Overlapper med …«.
- **`app/js/countdown.js`** (ny, lille): nedtællingsbaren – timer (30 s / 1 s), `visibilitychange`, `aria-live="polite"`
  kun ved skift.
- **`app/css/app.css`**: `.countdown` (fast øverst, under plan-bjælken), farver fra temaet.
- **`site.json`**: `timeZone`; `scripts/build.mjs` validerer den (`Intl.supportedValuesOf('timeZone')`).
- **SW**: ny fil i `SHELL_URLS` og navnetesten; VERSION op.

## Test
`tests/my-plan.test.mjs`: nat efter midnat, sommertid (CEST), telefonen i en anden tidszone, nu/næste/overlap,
før/efter festivalen, plan uden tider, tekster. Browser-tjek (Playwright) med en Smukfest-plan og et fast ur.
