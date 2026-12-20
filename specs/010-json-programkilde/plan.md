# Plan – feature 010

## Constitution Check
| Princip | Opfyldt ved |
|---|---|
| I Festival som data | Adapteren er generisk; Roskilde vælger den i `festivals/roskilde/config.json`; ingen navne i koden (testet) |
| II Ingen opdigtede fakta | Kun felter, kilden har; ukendt scene/ugyldig tid udelades; forkert år afvises (testet) |
| III Statisk først | Kilden er en statisk fil; Actions skriver `lineup.json`; ingen server |
| VII Hensynsfuld indsamling | Én betinget forespørgsel om dagen til en statisk fil (ETag). Kilden læser selv festivalens side med navngiven user-agent og efter robots.txt – uden proxy eller captcha-omgåelse |
| VIII Offline | Uændret: `lineup.json` caches network-first; fejl i kilden rører ikke den udgivne fil |
| IX Testdisciplin | `tests/json-adapter.test.mjs`: felter, aflysning, år, ETag/304, HTTP-fejl, bevarelse af egne tekster |

## Tekniske valg
- `scripts/adapters/json.mjs`: `fromLineup(data, festival)` (ren funktion) og `fetchLineup()` med `If-None-Match`.
  Returnerer `{ found, etag }` eller `{ unchanged }`; de andre adaptere returnerer stadig en liste.
- `scripts/lineup.mjs`: `json` i ADAPTERS; `--adapter <navn>`; `checked` og `sourceEtag` i `lineup.json`;
  sluttid gemmes ved starttid; kildens `info` (beskrivelse, genrer, land) udfylder kun manglende felter.
- Schemas: `lineup.schema.json` (`checked`, `sourceEtag`), `festival.schema.json` (adapter `json`).
- `app/js/festival.js`: »Program tjekket <dato>« over programmet.
- `.github/workflows/program-daily.yml`: 07:41 UTC (efter kildens 05:17), commit + deploy kun ved ændring.
- Roskilde: `adapter: json`, `check` = playlisten, `lineup.txt` slettet.

## Konsekvens ved skiftet
Tre navne fra playlisten står ikke i det officielle program (Celso Piña, Denzel Curry, Putumayo) og markeres aflyst;
G Jones b2b Eprom er nyt. Kommer de i programmet, markeres de som tilbage.
