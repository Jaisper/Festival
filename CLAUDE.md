# CLAUDE.md

## Arbejdsgang (spec-driven)
1. Læs `.specify/memory/constitution.md` – den går forud for alt andet.
2. Ny feature: opret `specs/NNN-kort-navn/` med `spec.md` → `plan.md` (inkl. Constitution Check) → `tasks.md`,
   før der skrives kode. Brug `/speckit.*`-kommandoerne hvis Spec Kit er installeret (`specify init --here --ai claude`).
3. Implementér task for task, og markér `[X]` i `tasks.md`.

## Regler
- Festivalspecifikke data (navn, datoer, farver, ikon, kilder) ligger kun i `festivals/<id>/config.json`.
- Efter ændring i en config: kør `npm run build` – `app/data/festivals.json`, `app/manifest.webmanifest` og
  `app/f/<id>/` genereres. `npm test` fejler, hvis de ikke er ajour.
- Nye eller ændrede farver: `npm test` tjekker kontrast (WCAG AA). Ikoner: `python3 scripts/build_icons.py`.
- Brugertekst på dansk, kode på engelsk.
- Lineup-kilder står i config (`lineup.url`, `lineup.artistPath`) – aldrig i `scripts/`. Ingen e-mailadresser eller anden persondata i repo, app eller logs.
- Kør `npm test` før commit. Hellere flere små commits pr. spec end én stor.
- Release: hæv versionen i `package.json`, tilføj en sektion øverst i `CHANGELOG.md`, tag `vX.Y.Z` på `main`.

## Struktur
- `festivals/<id>/config.json` – én pr. festival (schema: `schemas/festival.schema.json`)
- `site.json` – fælles indstillinger (fx tidspunkt for nyheder, `timeZone` for festivalernes lokale tid – valideres
  i build; ingen persondata); bygges til `app/data/site.json`
- `schemas/` – JSON-schemas for config og genererede data
- `scripts/build.mjs` – genererer data, manifester og festivalsider fra configs
- `scripts/build_icons.py` – genererer PNG-ikoner (192/512/180) pr. festival (monogram) og til appen (fra
  `assets/app-icon.png`, ejerens ikon: kvadratisk, fuld flade – telefonen runder hjørnerne)
- `scripts/convert_cached_lineup.mjs` – konverterer gamle apps' `CACHED_LINEUP` med `festivals/<id>/archive/<år>.json`
- `scripts/lineup.mjs` + `scripts/adapters/` – henter lineup til `app/data/<id>/<år>/lineup.json` (bevarer `firstSeen`)
- `scripts/news.mjs` – ugentlige nyheder i appen (specs/003): `app/data/news/<dato>.json` + `index.json`
- `scripts/adapters/` – `links` (artistlinks på festivalens programside), `embedded` (programdata, der ligger som JSON
  i siden – hvilke objekter og felter står i config `lineup.match`/`lineup.fields`; Smukfest) og `manual` (håndholdt
  liste i `festivals/<id>/lineup.txt`), `json` (en anden lineup-fil i vores eget format – som kilde eller som
  programfil `lineup.program` ved siden af den officielle playliste: dage/scener/tider, navne uden for playlisten får »?«, specs/010) og `spotify` (festivalens
  officielle playliste via Spotifys Web API, kun fra `lineup.owner`, flettet med `lineup.file`; secrets
  `SPOTIFY_CLIENT_ID`/`SPOTIFY_CLIENT_SECRET`); `scripts/probe.mjs` + workflow
  *Diagnose en kilde* viser svar, links og data i siden, når en kilde skal undersøges
- `scripts/enrich.mjs` – AI-tekst om nye navne (specs/003 rev. 3): Groq, valideret; gemmes på kunstneren
- `scripts/artist-sources.mjs` – gratis kilder uden nøgle: Wikidata → Wikipedia, MusicBrainz (genrer), festivalens kunstnerside
- `.github/workflows/news.yml` – fredag kl. 17: lineup → AI-tekst → udgave → build → commit → deploy
- `.github/workflows/program-daily.yml` – hver morgen: festivaler med programfil (`lineup.mjs --with-program`) → `reach.mjs` (Wikipedia-sprog pr. navn, specs/011) → `rumour-feeds.mjs` (overskrifter fra mediernes RSS → `app/data/rumours/feeds.json`, specs/011 v3) → `eu-festivals.mjs` (ugentligt: store navne på europæiske festivaler fra MusicBrainz → `app/data/rumours/europe.json`, cache i `cache/`, specs/011 v4) → build → commit → deploy (specs/010)
- `app/` – statisk PWA, udgives på GitHub Pages
  - `index.html` – festivalvælger; `f/<id>/index.html` – festivalside med eget manifest (eget hjemmeskærmsikon)
  - `js/core.js` (data og tema), `js/app.js` (vælger), `js/festival.js` (festivalside), `js/install.js` (genveje)
  - `js/schedule.js` (programlogik uden DOM, testes i Node), `js/program.js` (dagsplan, tidslinje, Min plan – specs/008;
    »Vis min plan« `#min-plan` – specs/013), `js/countdown.js` (nedtællingsbaren nu/næste – specs/013),
    `js/stages-now.js` (»Nu på scenerne« – alle scener nu/næste – specs/014),
    `js/mejer.js` + `js/mejer-app.js` (Mejer-terningespil på `mejer/` – specs/016),
    `js/yatzy.js` + `js/yatzy-app.js` (Yatzy på `yatzy/` – specs/017), `js/snyd.js` + `js/snyd-app.js` (Snyd på `snyd/` – specs/018),
    `js/day-pager.js` (dage som sider, man swiper imellem – specs/021; slås til med `dayPager: true` i config), `js/dice-cup.js` (fælles raflebæger og lyd),
    `js/weather.js` + `js/weather-chip.js` (vejret de næste timer, link til DMI – specs/015; sted i config `weather`)
  - `js/plans.js` (delte planer: initialer, plan-link `#plan=`, venners farver – specs/005 rev. 1; UI i `program.js`);
  `js/qr.js` (QR-encoder uden afhængigheder til plan-linket – specs/005 FR-006);
  `js/rumours.js` (Rygtebørsen: store navne fra de andre festivalers programmer, uden DOM – specs/011; UI i `festival.js`);
  - `js/recommend.js` (AI-anbefaler uden DOM) + `js/recommend-view.js` (♡, genrer) + `js/ai-key.js` (Groq-nøgle, fælles
    for sitet – specs/006); `worker/` er Cloudflare Workeren til den fælles nøgle (`site.json` → `ai.endpoint`);
    `js/colors.js` (læsbare festivalfarver `--time`/`--pop`)
  - `js/search.js` (søgning på tværs, uden DOM – specs/009), `js/news.js` (følg festivaler, ugens nyheder – specs/003),
    `js/news-view.js` (visning af en udgave), `js/archive.js` + `nyheder/index.html` (arkiv)
  - `sw.js` – offline-cache
- `tests/` – `node --test`
- `specs/` – én mappe pr. feature
