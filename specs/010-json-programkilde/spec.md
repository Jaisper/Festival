# Feature 010 – Program fra en ekstern lineup-fil (json-kilde)

**Status**: Implementeret · **Oprettet**: 2026-12-20 · **Constitution**: 1.1.0 (I, II, III, VII, VIII, IX)

## Formål
Roskilde Festivals side afviser vores automatiske opslag, så navnene blev hentet fra festivalens Spotify-playliste
og en håndliste – uden dage og scener. Ejerens eget projekt RoskildeProgram læser nu det officielle program hver dag
og udgiver det i *vores* lineup-format. Platformen skal bruge den fil som programkilde.

Kilde: `https://raw.githubusercontent.com/Jaisper/RoskildeProgram/main/data/2027/lineup.json`
(kontrol og visning: festivalens eget program, som festivalnavnet i toppen linker til).

## Brugerscenarier
1. Jeg åbner Roskilde-siden og ser navnene fordelt på de dage og scener, festivalen har offentliggjort; resten står
   under »Dag annonceres senere« / »Scene annonceres senere«.
2. Under festivalnavnet står »Program tjekket 20. december«, så jeg ved, hvor frisk programmet er.
3. Et navn, festivalen fjerner, vises som aflyst; mine planer og venners planer bevares.
4. Er kilden nede, ser jeg det senest kendte program.

## Krav
- **FR-001** Ny generisk lineup-adapter `json`: læser en https-URL til en fil i `schemas/lineup.schema.json`-formatet.
  Ingen festivalnavne i koden (I).
- **FR-002** Kun det dokumenterede format læses (festival, year, days, stages, artists, performances) – aldrig
  kildens kode. Forkert år eller form afvises, og intet skrives.
- **FR-003** Dag, scene, start- og sluttid videregives kun, når kilden har dem; ukendt scene eller ugyldig tid gættes
  ikke (II). Dage gøres til datoer i festivalens egne datoer (samme regel som andre adaptere).
- **FR-004** Betinget opslag med ETag (`If-None-Match`); 304 = uændret, kun tjek-datoen opdateres.
- **FR-005** `lineup.json` får `checked` (sidste vellykkede tjek) og `sourceEtag`. Festivalsiden viser
  »Program tjekket <dato>«.
- **FR-006** Fejl i kilden (netværk, HTTP-fejl, ugyldig JSON, forkert år) skriver intet – senest kendte program står.
  Sikkerhedsnettet (højst 20 % forsvinder pr. kørsel, 002 FR-004) gælder også her.
- **FR-007** Aflyste optrædener i kilden udelades af adapteren og markeres derfor `cancelled` af den fælles
  sammenfletning – adskilt fra almindelige opdateringer; et navn, der kommer igen, markeres som tilbage.
- **FR-008** Stabile id'er (`<festival>-<år>-<slug>`) og `firstSeen` bevares; egne AI-tekster og genrer overskrives
  ikke – kildens officielle beskrivelse udfylder kun huller. Brugerdata (planer, ♥, venner) ligger i telefonen og
  berøres ikke.
- **FR-009** Daglig kørsel (`program-daily.yml`) for festivaler med `json`-kilde; de ugentlige nyheder er uændrede.
  Historik over programændringer = git-historikken for `lineup.json` (én commit pr. dag med ændringer).
- **FR-010** Roskildes Spotify-playliste bruges kun som kontrol (`lineup.check`); håndlisten `lineup.txt` udgår.

## Uden for scope
- Spilletider, før kilden har dem. Push-besked ved programændringer.
