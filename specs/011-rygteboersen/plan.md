# Plan – feature 011 (version 1)

## Constitution Check
| Princip | Opfyldt ved |
|---|---|
| I Festival som data | `rumours.js` kender ingen festival; alt kommer fra `festivals.json` og `lineup.json` (navnetesten dækker filen) |
| II Ingen opdigtede fakta | Kun navne fra de andre festivalers egne programmer; hvert rygte viser festival og dag som bevis; tydeligt mærket »ikke bekræftet«; aflyste og »?«-navne tæller ikke |
| III Statisk først | Beregnes i browseren af statiske filer |
| IV Dataminimering | Intet gemmes; intet sendes nogen steder |
| V Ingen tredjeparts-scripts | Ingen nye kilder eller scripts |
| VI Tilgængelighed | `<details>`/`<summary>`; styrken har `aria-label`; farver fra temaet (kontrasttestet) |
| VII Hensynsfuld indsamling | Ingen ny indsamling i version 1 |
| VIII Offline | De andre programmer caches som før af service workeren; uden net vises »Ingen rygter« |
| IX Testdisciplin | `tests/rumours.test.mjs` |

## Tekniske valg
- `app/js/rumours.js` (uden DOM): `families`, `gapDays`, `profile`, `rumoursFor(target, festivals, lineups)`.
- Point: nærhed 3 (≤ 3 dage), 2 (≤ 10), 1 (≤ 45) pr. optræden; +2 ved stilmatch, −1 når navnet har genrer, der ikke
  passer. Med ≥ 3 point er det et rygte. Styrke: ≥ 6 → 3, ≥ 4 → 2, ellers 1.
- Festivalens profil kræver mindst 8 navne med genrer; stærk stil = ≥ 15 % (og mindst 2); smal = én stil ≥ 60 % af
  mindst 15.
- `festival.js`: `rumourSection` – foldet `<details>`, henter de andre programmer ved første åbning.
- SW v27 (`js/rumours.js` i shell).

## Forhåndsvisning med rigtige data (december 2026)
- Copenhell: Slash (Tinderbox, metal).
- Roskilde: Ashes of Billy, Boaboa, Carllo Yaboy, Kind mod Kind, Kliken, Mille, Sivas, Smøgmænd, Von Quar.
- Tinderbox: popnavne fra Roskilde og rocknavne fra Copenhell (fx Clutch, D-A-D).
- Smukfest: ingen.

## Revision 1 – kun store navne
- `scripts/artist-sources.mjs`: `wikipediaCount(entity)` – sprogudgaver af Wikipedia blandt Wikidatas sitelinks
  (Commons, Wikispecies m.fl. tæller ikke). `artistSource` returnerer `wikipedias`; `enrich.mjs` gemmer det.
- `scripts/reach.mjs`: udfylder `wikipedias` for alle aktive navne uden tal (højst 200 pr. festival pr. kørsel,
  ét navn i sekundet, venter ved HTTP 429, stop efter 3 fejl i træk). Intet match → `reachChecked`, nyt forsøg efter 30 dage. Trin i
  `program-daily.yml` (fejl stopper ikke programmet). Schema: `wikipedias`, `reachChecked`.
- `rumours.js`: `BIG_NAME = 20`; ukendt tal = lille. +1 point ved ≥ 50 sprog. Én festival i nærheden er nok.
- Constitution VII: Wikidatas API med navngiven user-agent, få forespørgsler og pause; samme kilde som AI-teksten.
- Tests: `tests/reach.test.mjs` (tælling, udfyldning, tvetydige navne, 30 dage, stop ved fejl).

## Senere (version 2)
Turnédatoer fra en åben kilde (Bandsintown e.l.), hvis vilkårene tillader det – med kilden vist ved hvert rygte.

## Version 2 – turnédatoer (Ticketmaster Discovery API)

### Constitution Check
| Princip | Opfyldt ved |
|---|---|
| I Festival som data | Vinduer, lande og grænser er generiske; festivalerne kommer fra config |
| II Ingen opdigtede fakta | Kun koncerter, Ticketmaster viser; hvert rygte linker til koncerten; mærket »ikke bekræftet« |
| III Statisk først | Hentes i Actions; appen læser en statisk JSON-fil |
| IV Dataminimering | Intet om de besøgende; kun navn, dato, by, land, spillested og link pr. koncert |
| V Ingen tredjeparts-scripts | Intet Ticketmaster-script eller widget i appen – kun links |
| VII Hensynsfuld indsamling | Officielt API med nøgle, én kørsel om ugen, ≤ 2 kald/s, langt under kvoten; ingen skrabning |
| VIII Offline | Filen caches network-first som andre data |
| IX Testdisciplin | Adapter testet mod gemte svar; regler for hul/nærhed/stil testet |

### Tekniske valg
- `scripts/tours.mjs`: `GET https://app.ticketmaster.com/discovery/v2/events.json?classificationName=music&countryCode=<land>&startDateTime=…&endDateTime=…&size=200&page=…`
  pr. land pr. festivalvindue (højst 5 sider; under 1000 resultater pr. søgning). Ét samlet vindue for festivaler, der
  overlapper. Overslag: under 400 kald om ugen.
- Kunstnere fra `_embedded.attractions`; begivenheder med flere end 6 kunstnere (festivaler) springes over.
- Wikipedia-sprog pr. navn via `wikidataArtist` + `wikipediaCount`, gemt i `app/data/rumours/reach.json`
  (genbruges; nyt opslag efter 30 dage).
- Output `app/data/rumours/<år>.json`: `{ checked, source: "Ticketmaster Discovery API", artists: [{ name, wikipedias,
  genres?, shows: [{ date, city, country, venue, url }] }] }` – kun kommende koncerter.
- `rumours.js`: `tourRumours(target, tours, lineups)` → samme form som version 1 + `shows`, `gap: 'hole'|'near'`;
  sammenflettes med version 1 i `festival.js`.
- `news.yml` (fredag) får trinnet efter `lineup.mjs`; SW-version op.
- Fjernelse på anmodning (24 timer): slet navnet i `app/data/rumours/<år>.json`, tilføj det i
  `festivals/_rumours-exclude.json` (læses af `tours.mjs`), commit og kør `pages.yml`.
- Sidefod: »Appen indsamler ingen data om dig. Turnédatoer i Rygtebørsen: Ticketmaster.«

### Forudsætning
Ejeren opretter en gratis nøgle (Consumer Key) på developer.ticketmaster.com og gemmer den som GitHub-secret
`TICKETMASTER_API_KEY` i Jaisper/Festival. Nøglen kommer aldrig i repoet eller chatten.

## Version 3 – åbne rygtekilder
- Punkt 1: kun links (constitution II og VII uændret opfyldt – intet hentes eller gengives). Linkene valideres i
  build (https, `{q}` i søgelinks) og testes. `rel="noopener"`, nyt vindue.
- Punkt 2: RSS-feeds, som siderne selv udgiver; én gang om ugen; navngiven user-agent; robots.txt overholdes; kun
  titel, dato, link og kilde gemmes (ingen brødtekst); filtreret på festivalens navn. AI bruges ikke.

## Version 5 – stilen skal passe
- `scripts/artist-sources.mjs`: `entityGenres(entity)` (P136, ellers MusicBrainz) – deles af `artistSource` og
  `reach.mjs`.
- `scripts/reach.mjs`: slår også navne op, der har `wikipedias` men ingen genrer; `genresChecked` (30 dage). Første
  kørsel ≈ 200 navne (ca. 10 min) – trinnet får `timeout-minutes: 20`; schema: `genresChecked`.
- `app/js/rumours.js`: stilreglen samlet ét sted (FR-025–028); `−1` for manglende stilmatch udgår.
- Tests: `tests/rumours.test.mjs` (pop/elektronisk festival, ukendt stil, metal som stærk familie),
  `tests/reach.test.mjs` (genrer fra Wikidata og MusicBrainz).
