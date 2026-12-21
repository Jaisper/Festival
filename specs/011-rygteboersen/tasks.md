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
- [X] T105 Metalreglen også for navne uden genrer → løst i version 5 (genrer hentes; metal kun hvor metal er stærk)

## Version 2 – turnédatoer
- [-] T201 Ejeren: gratis nøgle på developer.ticketmaster.com – udgår (kræver virksomhed); erstattet af version 4
- [ ] T202 `scripts/tours.mjs` + tests mod gemte svar (sider, festival-begivenheder, kun kommende, eksklusionsliste)
- [ ] T203 `reach.json`-cache for navne uden for appens programmer
- [ ] T204 `tourRumours` i `rumours.js` (hul / nærhed / stil) + tests
- [ ] T205 Visning i `festival.js`: by, land, dato, link, »Kilde: Ticketmaster«; sidefodsnote; SW-version
- [ ] T206 Trin i `news.yml`; første rigtige kørsel og justering

## Version 3 – åbne rygtekilder
- [X] T301 Tjek af kilderne fra GitHubs servere (feeds, søgeadresser, robots) – se spec
- [X] T302 »Følg rygterne«: `site.json` `rumours.search`/`links`, `rumourLinks` i festival-schema, Roskilde →
  r/roskildefestival; validering i build + test; SW v28
- [X] T303 Constitution II og VII: citerede rygter og RSS-overskrifter (v1.2.0)
- [X] T304 `scripts/rumour-feeds.mjs`: Festileaks/Soundvenue/GAFFA-feeds → overskrifter, der nævner festivalen
  (robots.txt, ETag, 180 dage, højst 20 pr. festival); dagligt i `program-daily.yml`; `tests/rumour-feeds.test.mjs`
- [X] T305 »Nævnt af <kilde>« ved store navne i Rygtebørsen + listen »I medierne«; SW v29
- [X] T306 Første rigtige kørsel (20/12): GAFFA gav 34 træf, men næsten alle var nyheder (»Smukfest annoncerer 17 nye
  navne«), ikke rygter → kun overskrifter med rygteord (rygte, gæt, bud på, book de her, kan erstatte, leak, gerucht …
  eller spørgsmålstegn til sidst); gemte overskrifter filtreres også. Tilbage: 3 for Roskilde. Ingen falske træf på
  festivalnavnene.

## Version 4 – andre europæiske festivaler (MusicBrainz)
- [X] T401 Måling af MusicBrainz' dækning (koncerter: tynd; festivaler 2027: god for metal/rock)
- [X] T402 `scripts/eu-festivals.mjs` (søgning, steder, optrædende, Wikidata-SPARQL, cache) + `tests/eu-festivals.test.mjs`
- [X] T403 `rumours.js`: europæiske optrædener + `tourHole`; visning med by og MusicBrainz-link; tests
- [X] T404 Ugentligt trin i `program-daily.yml` (`git add app cache`)
- [X] T405 Første rigtige kørsel i Actions (21/12): 205 store navne – men metal overalt → version 5

## Version 5 – stilen skal passe
- [X] T501 `entityGenres` + genrer i `reach.mjs` (`genresChecked`, schema, timeout i `program-daily.yml`); tests
- [X] T502 Stilreglen i `rumours.js` (FR-025–028); tests; tekst i Rygtebørsen; SW v32
- [X] T504 Første kørsel (21/12) stoppede ved HTTP 429 under genre-opslaget → venter og prøver igen; fejl stopper
  ikke resten (rækkevidden gemmes, genrerne prøves næste dag)
- [ ] T503 Efter første daglige kørsel med genrer: tjek rygterne for hver festival (især Distortion og Heartland)
