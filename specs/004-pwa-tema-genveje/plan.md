# Plan – feature 004

## Constitution Check
| Princip | Opfyldt ved |
|---|---|
| I Festival som data | Festivalsider, manifester og ikoner genereres fra config; test forbyder festival-ID'er i `app/js`, `sw.js`, `css` |
| VI Egen identitet | Farver fra config som CSS-variabler; kontrasttest (4,5:1 tekst, 3:1 stor tekst) |
| VIII Offline | Service worker: skal pre-cachet, øvrigt stale-while-revalidate, data network-first |
| IX Testdisciplin | `node --test`: schema, kontrast, ikoner, manifester, `build --check` |

## Teknisk valg: ét manifest pr. festival
Et hjemmeskærmsikon pr. festival kræver, at hver festival har sin egen side med eget manifest og egen
`apple-touch-icon`. Både iOS (web clip) og Android (separat `id` og `scope`) behandler dem så som selvstændige
genveje, der åbner direkte i festivalen. App-manifestets `shortcuts` giver desuden langt-tryk-menu på Android/desktop
(iOS understøtter ikke `shortcuts`).

## Farvekilder
- Copenhell: `#0a0a0a`, accent `#c23c2c` – fra Jaisper/CopenHell
- Roskilde: `#e8621e` – fra Jaisper/Roskilde; brødtekst mørk på orange for at overholde AA
- Smukfest: pladsholder (skovgrøn `#0f3d2e`, gul accent), `verify: true` – afventer Smukfests egne farver
