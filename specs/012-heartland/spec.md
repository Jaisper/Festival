# Feature 012 – Heartland Festival

**Status**: I gang · **Oprettet**: 2026-12-21 · **Constitution**: 1.3.0 (I, II, VI, IX)

## Formål
Ejeren (ønske fra en ven): Heartland på listen som nr. 4, efter Smukfest. Constitution I gør det til konfiguration:
`festivals/heartland/config.json`; scope-listen i constitution udvides (1.3.0).

## Krav
- **FR-001** Config med navn, by (Egeskov, Fyn), hjemmeside og programside fra heartlandfestival.dk.
- **FR-002** Datoer fra festivalens egen side: sidetitlen »Heartland — 10 – 12 JUNI 2027 @ Egeskov« (hentet fra GitHubs
  servere 2026-12-21) → 10.–12. juni 2027, `verify: false`.
- **FR-003** Rækkefølge (`order`): Copenhell 1, Roskilde 2, Smukfest 3, Heartland 4, Tinderbox 5, NorthSide 6,
  Distortion 7 – forside, festivalvalg og nyheder.
- **FR-004** Farver: pladsholder (slotspark-grøn og messing), `theme.verify: true`, indtil Heartlands egne farver er
  fundet. Kontrast testes som for de øvrige. Ikoner, festivalside, manifest og genvej genereres (004).
- **FR-005** Program: programsiden har endnu ingen kunstnerlinks (december 2026). Kilde vælges, når den findes:
  officiel Spotify-playliste (guldstandard, spec 010) eller programsiden. Indtil da vises festivalen uden program.
- **FR-006** Ingen favoriteksempler (AI-anbefaler) før vi ved, hvad Heartlands publikum hører – opfindes ikke.

## Bemærk
Heartland ligger samme dage som NorthSide (10.–12. juni), så de to deler navne i Rygtebørsen, når programmerne kommer.
