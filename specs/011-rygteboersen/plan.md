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
