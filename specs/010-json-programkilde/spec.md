# Feature 010 – Program fra en ekstern lineup-fil (programfil + officiel playliste)

**Status**: Implementeret (revision 1) · **Oprettet**: 2026-12-20 · **Constitution**: 1.1.0 (I, II, III, VII, VIII, IX)

## Formål
Ejerens projekt RoskildeProgram læser festivalernes officielle programsider hver dag og udgiver dem i *vores*
lineup-format – med dage, scener og (når de kommer) tider:

| Festival | Programfil |
|---|---|
| Roskilde | `https://raw.githubusercontent.com/Jaisper/RoskildeProgram/main/data/2027/lineup.json` |
| NorthSide | `https://raw.githubusercontent.com/Jaisper/RoskildeProgram/main/data/2027/northside/lineup.json` |
| Tinderbox | `https://raw.githubusercontent.com/Jaisper/RoskildeProgram/main/data/2027/tinderbox/lineup.json` |

**Revision 1 (ejerens beslutning):** festivalernes egne officielle playlister er guldstandarden for, *hvem* der
spiller. Programfilen giver dage, scener, tider og officielle beskrivelser. Navne, der kun findes i programfilen,
vises med »?«.

## Brugerscenarier
1. Jeg åbner Roskilde-siden og ser navnene fordelt på de dage og scener, festivalen har offentliggjort; resten står
   under »Dag annonceres senere« / »Scene annonceres senere«.
2. Et navn, der står på festivalens hjemmeside, men endnu ikke på den officielle playliste, vises som »G Jones b2b
   Eprom ?« – med forklaring ved tryk/hover og for skærmlæsere.
3. Et navn på den officielle playliste vises altid, også når programfilen mangler det.
4. Under festivalnavnet står »Program tjekket 20. december«.
5. Er en kilde nede, ser jeg det senest kendte program.

## Krav
- **FR-001** Ny generisk lineup-adapter `json`: læser en https-URL til en fil i `schemas/lineup.schema.json`-formatet.
  Den kan være festivalens kilde (`lineup.adapter: json`) eller programfil ved siden af (`lineup.program`).
  Ingen festivalnavne i koden (I).
- **FR-002** Kun det dokumenterede format læses (festival, year, days, stages, artists, performances) – aldrig
  kildens kode. Forkert år eller form afvises, og intet skrives.
- **FR-003** Dag, scene, start- og sluttid videregives kun, når kilden har dem; ukendt scene eller ugyldig tid gættes
  ikke (II). Dage gøres til datoer i festivalens egne datoer.
- **FR-004** Som primær kilde: betinget opslag med ETag (`If-None-Match`); 304 = uændret, kun tjek-datoen opdateres.
  Som programfil hentes den hver gang (lille statisk fil, én gang om dagen).
- **FR-005** `lineup.json` får `checked` (sidste vellykkede kørsel). Festivalsiden viser »Program tjekket <dato>«.
- **FR-006** Fejl i en kilde (netværk, HTTP-fejl, ugyldig JSON, forkert år, Spotify-nøgler mangler) skriver intet –
  senest kendte program står. Sikkerhedsnettet (højst 20 % forsvinder pr. kørsel, 002 FR-004) gælder også.
- **FR-007** Aflysning: et navn, der forsvinder fra den officielle liste og programfilen, markeres `cancelled`
  (adskilt fra almindelige opdateringer); et navn, der kommer igen, markeres som tilbage.
- **FR-008** Stabile id'er: vores id er slug af navnet (`<festival>-<år>-<slug>`); programfilens egne id'er bruges
  ikke. `lineup.program.aliases` kobler afvigende stavning (fx »Bicep (Live)« → `bicep`). `firstSeen`, egne AI-tekster
  og genrer bevares – kildens beskrivelse udfylder kun huller. Brugerdata (planer, ♥, venner) berøres ikke.
- **FR-009** Daglig kørsel (`program-daily.yml`) for festivaler med `lineup.program`; de ugentlige nyheder er
  uændrede. Historik over programændringer = git-historikken for `lineup.json`.
- **FR-010** Guldstandard (rev. 1): den officielle playliste (`lineup.adapter: spotify`, kun festivalens egen konto)
  bestemmer hvem. Navne kun i programfilen får `unconfirmed: true` og vises med »?« i programmet og nyhederne – medmindre festivalen har `lineup.program.confirms: true` (Tinderbox,
  ejeren 2026-12-28: programmet på festivalens egen hjemmeside er også officielt, fx Magicbox-DJ'er uden for playlisten);
  flaget forsvinder, når playlisten får navnet. Uden playliste (fx manglende nøgler) bruges programfilen ikke alene.

## Uden for scope
- Spilletider, før kilderne har dem. Push-besked ved programændringer. »?« i søgningen (009).
