# Tasks – feature 011 (version 1)
- [X] T001 `app/js/rumours.js`: stilfamilier, festivalprofil, afstand og point
- [X] T002 `tests/rumours.test.mjs`: smal festival, to-festivaler-reglen, aflyst/»?«/fjern festival, eget navn, andet år
- [X] T003 `festival.js` + `app.css`: foldet sektion »Rygtebørsen – ikke bekræftet« med dokumentation og links
- [X] T004 SW v27 + navnetest (constitution I)
- [X] T005 Tjek i browser med rigtige data (Copenhell, Roskilde, Tinderbox)
- [X] T006 (version 2) Vurdér turnékilde og vilkår (Ticketmaster valgt – se spec)

## Revision 1 – kun store navne
- [X] T101 `wikipediaCount` + `wikipedias` fra `artistSource`/`enrich.mjs`; schema
- [X] T102 `scripts/reach.mjs` + trin i `program-daily.yml`; `tests/reach.test.mjs`
- [X] T103 `rumours.js`: kun navne med ≥ 20 Wikipedia-sprog; én festival i nærheden er nok; tal vises
- [X] T104 Justér grænsen efter den første rigtige kørsel (20 sprog holder: Copenhell → Slash; Roskilde → Robbie
  Williams, Take That, Judas Priest m.fl.; ingen lokale navne)
- [ ] T105 Metalreglen også for navne uden genrer (fx via Copenhell-profilen): Roskilde får Cryptopsy og Gwar

## Version 2 – turnédatoer
- [ ] T201 Ejeren: gratis nøgle på developer.ticketmaster.com → GitHub-secret `TICKETMASTER_API_KEY`
- [ ] T202 `scripts/tours.mjs` + tests mod gemte svar (sider, festival-begivenheder, kun kommende, eksklusionsliste)
- [ ] T203 `reach.json`-cache for navne uden for appens programmer
- [ ] T204 `tourRumours` i `rumours.js` (hul / nærhed / stil) + tests
- [ ] T205 Visning i `festival.js`: by, land, dato, link, »Kilde: Ticketmaster«; sidefodsnote; SW-version
- [ ] T206 Trin i `news.yml`; første rigtige kørsel og justering
