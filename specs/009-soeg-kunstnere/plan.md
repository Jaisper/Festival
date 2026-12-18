# Plan – feature 009

## Constitution Check
| Princip | Opfyldt ved |
|---|---|
| I Festival som data | Søgningen læser `festivals.json` og `lineup.json`; ingen festivalnavne i koden (testet) |
| II Ingen opdigtede fakta | Resultater kun fra lineup-filer; navne vises som kilden skriver dem |
| IV Dataminimering | Søgning sker i browseren; intet sendes |
| VIII Offline | Lineup-filer caches af service workeren (data network-first) |
| IX Testdisciplin | Normalisering, gruppering og festival-/bysøgning testes i Node (`app/js/search.js` uden DOM) |

## Tekniske valg
- `app/js/search.js` (uden DOM): `normalize()`, `buildIndex(festivals, lineups)`, `search(index, query)`.
- Forsiden (`app.js`): søgefelt over festivalkortene; festivalkortene filtreres efter festival/by, og
  kunstnerresultater vises over dem. Hentning af lineups starter ved første fokus/indtastning.
- Mærkat → `f/<id>/?year=<år>#<performance-id>`; festivalsiden ruller til kortet og fremhæver det.
