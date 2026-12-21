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
- **FR-005** Program: festivalens officielle Spotify-playliste »Heartland 2027« (ejer `heartlandfestivaldk`, fundet med
  `spotify-find` 2026-12-21: 15 kunstnere, bl.a. Jennifer Lopez, Massive Attack, Thomas Helmig) – guldstandard som for
  de øvrige (spec 010). Programsiden har endnu ingen kunstnerlinks.
- **FR-007** Programfil fra RoskildeProgram (`data/2027/heartland/lineup.json`, ejerens besked 2026-12-21) giver dage,
  scener og tider som for NorthSide og Tinderbox (spec 010). Den daglige kørsel tager Heartland med. Indtil filen er
  udgivet (HTTP 404), bruges kun playlisten – uden fejl.
- **FR-006** Favoriteksempler fra playlisten (Massive Attack, Thomas Helmig, Jennifer Lopez).

## Bemærk
Heartland ligger samme dage som NorthSide (10.–12. juni), så de to deler navne i Rygtebørsen, når programmerne kommer.
