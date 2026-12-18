# Plan – feature 007

## Constitution Check
| Princip | Opfyldt ved |
|---|---|
| Rammer (scope) | Constitution 1.1.0 udvider scope til seks festivaler – begrundet i denne spec |
| I Festival som data | Kun nye `config.json`-filer + genererede filer. Ingen ændring i `app/js`, `sw.js` eller `scripts/` |
| II Ingen opdigtede fakta | Datoer fra ejerens oversigt, markeret `verify: true` og med kilden angivet. Ingen lineup-kilde gættes |
| VI Egen identitet | Pladsholderfarver med `theme.verify: true`; kontrasttest gælder alle |
| IX Testdisciplin | Scope-testen lister seks festivaler; schema, kontrast, ikoner og ajour-tjek kører for alle |

## Tekniske valg
- `edition.source` accepterer nu også `manuel: <beskrivelse>` for data, der ikke har en URL (her ejerens oversigt).
  Sådanne datoer skal altid have `verify: true` (testet).
- Monogrammer: TB, NS, DI.
- `programUrl` = festivalens forside, indtil programsiden er kendt.
