# Plan – feature 010 (revision 1)

## Constitution Check
| Princip | Opfyldt ved |
|---|---|
| I Festival som data | Adapter og sammenfletning er generiske; festivalerne vælger kilde, programfil og aliasser i deres config; ingen navne i koden (testet) |
| II Ingen opdigtede fakta | Kun felter, kilderne har; ukendt scene/ugyldig tid udelades; forkert år afvises; navne uden officiel bekræftelse vises med »?« (testet) |
| III Statisk først | Kilderne er statiske filer og Spotifys Web API i Actions; ingen server |
| VII Hensynsfuld indsamling | Én forespørgsel om dagen til en statisk fil pr. festival. RoskildeProgram læser selv festivalernes sider med navngiven user-agent og efter robots.txt – uden proxy eller captcha-omgåelse |
| VIII Offline | Uændret: `lineup.json` caches network-first; fejl i en kilde rører ikke den udgivne fil |
| IX Testdisciplin | `tests/json-adapter.test.mjs`: felter, aflysning, år, ETag/304, HTTP-fejl, egne tekster bevares, playliste + programfil med alias og »?« |

## Tekniske valg
- `scripts/adapters/json.mjs`: `fromLineup(data, festival)` (ren funktion) og `fetchLineup()` med `If-None-Match`.
- `scripts/lineup.mjs`: `withProgram(found, programActs, aliases)` – playlistens navne + programfilens dag/scene/tid/
  info; navne kun i programfilen får `unconfirmed`. `--with-program` og `--adapter <navn>`. `checked` i `lineup.json`.
- Schemas: `lineup.schema.json` (`checked`, `sourceEtag`, `performances[].unconfirmed`), `festival.schema.json`
  (adapter `json`, `lineup.program { url, aliases }`).
- Frontend: »?« (med `title` og skærmlæsertekst) i programkort og nyheder; »Program tjekket <dato>«. SW v23.
- `.github/workflows/program-daily.yml`: 07:41 UTC (efter kildens 05:17), commit + deploy kun ved ændring.
- Config: Roskilde, NorthSide og Tinderbox beholder deres officielle playliste som adapter og får `lineup.program`.
  Aliasser: Roskilde `patti-smith-quartet → patti-smith`, NorthSide `bicep-live → bicep`, Tinderbox
  `slash-featuring-myles-kennedy-and-the-conspirators → slash`. Roskildes tomme håndliste er slettet.

## Simuleret første kørsel (playlistens navne fra seneste lineup + rigtige programfiler)
- Roskilde: 50 navne · 20 med dag · 4 med scene · »?«: G Jones b2b Eprom.
- NorthSide: 33 navne · 27 med dag · ingen »?« (Bryartz, Calvin Harris, Chris Lake, Marshmello, Milo J og The Subs
  står på playlisten, men ikke i programfilen – de vises uden dag).
- Tinderbox: 26 navne · 2 med dag · 5 med scene · »?«: Argy, Benwal, Lilly Palmer, Rune Rask, Sebastian Ingrosso.
