# Feature 007 – Flere festivaler: Tinderbox, NorthSide og Distortion

**Status**: I gang · **Oprettet**: 2026-12-18 · **Constitution**: 1.1.0 (I, II, VI, IX)

## Formål
Udvid fra tre til de seks store danske festivaler: Roskilde Festival, Smukfest, Tinderbox, NorthSide, Copenhell og
Distortion. Constitution I gør det til ren konfiguration: én ny mappe pr. festival.

## Krav
- **FR-001** `festivals/<id>/config.json` for `tinderbox`, `northside` og `distortion` (schema fra 001).
- **FR-002** Datoer 2027 fra ejerens oversigt (skærmbillede 2026-12-18) – `verify: true`, indtil de er bekræftet på
  festivalens egen side.
- **FR-003** Hver festival sine egne farver (constitution VI). Indtil festivalens egne farver er fundet: pladsholder,
  `theme.verify: true`. Kontrast testes som for de øvrige.
- **FR-004** Ikoner, festivalside, manifest og genvej genereres som for de øvrige (004).
- **FR-005** Nyhedsbrevet (003) kan vælge de nye festivaler; lineup hentes først, når en kilde er fundet (`lineup` i config).

## Data fra ejerens oversigt
| Festival | Datoer | Sted |
|---|---|---|
| Roskilde Festival | 26. juni – 3. juli | Dyrskuepladsen, Roskilde |
| Smukfest | 1.–8. aug. | Bøgeskoven, Skanderborg |
| Tinderbox | 24.–26. juni | Tusindårsskoven, Odense |
| NorthSide | 10.–12. juni | Eskelunden, Aarhus |
| Copenhell | 23.–26. juni | Refshaleøen, København |
| Distortion | 2.–6. juni | Københavns gader |

## Uden for scope
Månedsfilter og søgning i festivalvælgeren (se skærmbilledet) – egen feature, hvis ønsket.
