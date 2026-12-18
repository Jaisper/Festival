# Tasks – feature 003

## Fælles (fra revision 1)
- [X] T001 `lineup` i festival-schema (url, artistPath, verify) + kilder for Copenhell og Roskilde
- [X] T002 Adapter `links` (`scripts/adapters/links.mjs`) + tests mod HTML-fixtures
- [X] T003 Lineup-merge med bevaret `firstSeen`, baseline, `cancelled` og sikkerhedsnet (`scripts/lineup.mjs`) + tests
- [X] T007 Test: ingen festival-ID'er i `scripts/` (constitution I)
- [ ] T009 Gem rigtige sider som fixtures (`tests/fixtures/<id>/`) fra første kørsel, bekræft kilder → `verify: false`
- [ ] T010 Find kilde til Smukfests lineup → `lineup` i config

## Revision 2, del 1 – nyheder i appen
- [X] T030 `scripts/news.mjs`: ugens udgave og indeks, ingen tom udgave, aldrig to samme dag + tests
- [X] T031 `news.yml`: fredag kl. 17 dansk tid, lineup → udgave → build → commit → deploy
- [X] T032 `app/js/news.js`: følg-liste, filtrering, ulæst-markering + tests
- [X] T033 Forsiden: »Følg festivaler«, seneste udgave, tidligere uger; festivalsiden: »Følg«
- [X] T034 Fjern mail: `newsletter.mjs`, `smtp.mjs`, `newsletter.yml`, tilmeldingsmail, adressen i `site.json`
- [X] T035 Dokumentation: README, CLAUDE.md, CHANGELOG

## Revision 3 – AI-tekst og arkiv
- [X] T050 `lineup.schema.json`: `descriptionUrl` på kunstner
- [X] T051 `scripts/enrich.mjs`: kildeopslag (Wikidata/Wikipedia/MusicBrainz/festivalens side – Last.fm droppet), Groq med fallback, validering (navn, flertydighed, årstal, længde) + tests
- [X] T052 `news.mjs`: tekst, genrer og kilde på hvert navn i udgaven
- [X] T053 Visning: tekst, genrer og »AI-sammenfattet fra <kilde>« i nyhederne
- [X] T054 Arkivside med alle udgaver, eget link pr. udgave, mine/alle festivaler
- [X] T055 `news.yml`: berig-trin med `GROQ_API_KEY`; dokumentation
- [X] T056 Secret i GitHub (ejeren)

## Revision 2, del 2 – push (kræver Cloudflare)
- [ ] T040 Cloudflare Worker (KV): subscribe/unsubscribe/notify + tests; deploy-workflow
- [ ] T041 VAPID-nøgler; »Slå push til« i appen (kun når appen er på hjemmeskærmen på iPhone)
- [ ] T042 `news.yml` kalder `/push/notify` efter udgivelse
