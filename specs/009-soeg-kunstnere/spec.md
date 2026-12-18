# Feature 009 – Søg kunstnere på tværs af festivaler

**Status**: Implementeret · **Oprettet**: 2026-12-18 · **Constitution**: 1.1.0 (I, II, VIII)

## Formål
Brugeren skal kunne søge en kunstner og se, hvilke af de seks festivaler kunstneren spiller på.

## Brugerscenarier
1. Jeg skriver »ghost« i søgefeltet på forsiden og ser Ghost med en mærkat for hver festival, de spiller på
   (i festivalens farver, med dag og scene, hvis de kendes).
2. Jeg trykker på en mærkat og lander på festivalens side ved kunstnerens kort i programmet.
3. Søgningen finder også festivaler ud fra navn og by (»aarhus« → NorthSide).

## Krav
- **FR-001** Søgefelt på forsiden; resultater mens man skriver. Ingen store/små bogstaver, accenter eller
  tegnsætning tæller (»sigur ros« finder »Sigur Rós«, »motorhead« finder »Motörhead«).
- **FR-002** Samme kunstner på flere festivaler vises som ét resultat (samme normaliserede navn; senere `spotifyId`, 001 FR-005).
- **FR-003** Hver festival søges i det nyeste år, der har lineup (samme regel som festivalsiden, 008 FR-008). Året vises
  på mærkaten, når det ikke er festivalens kommende udgave.
- **FR-004** Kun navne fra lineup-filerne (constitution II). Aflyste optrædener vises ikke.
- **FR-005** Lineup-filerne hentes først, når man begynder at søge; søgning virker offline, når de er hentet (VIII).
- **FR-006** Ingen søgeord forlader telefonen (ingen server, ingen logs).
