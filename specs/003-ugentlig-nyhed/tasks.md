# Tasks – feature 003

## Hurtig start (Actions + modtagerliste i secret)
- [X] T001 `lineup` i festival-schema (url, artistPath, verify) + kilder for Copenhell og Roskilde
- [X] T002 Adapter `links` (`scripts/adapters/links.mjs`) + tests mod HTML-fixtures
- [X] T003 Lineup-merge med bevaret `firstSeen`, baseline, `cancelled` og sikkerhedsnet (`scripts/lineup.mjs`) + tests
- [X] T004 Nyhedsbrev: udvælgelse af nye navne, gruppering pr. modtager, HTML + tekst, escaping, ingen tom mail
      (`scripts/newsletter.mjs`) + tests
- [X] T005 SMTP-klient uden afhængigheder (`scripts/smtp.mjs`) + test mod lokal SMTP-server
- [X] T006 Workflow `.github/workflows/newsletter.yml` (ugentligt, `dry_run`, commit efter afsendelse)
- [X] T007 Test: ingen festival-ID'er i `scripts/` (constitution I)
- [X] T008 Dokumentation: README, CLAUDE.md, CHANGELOG
- [ ] T009 Gem rigtige sider som fixtures (`tests/fixtures/<id>/`) fra første kørsel, bekræft kilder → `verify: false`
- [ ] T010 Find kilde til Smukfests lineup → `lineup` i config
- [ ] T011 Beslut mailtjeneste og afsenderdomæne (åbne punkter i plan.md) – ugedag/tid besluttet: fredag kl. 17
- [ ] T012 Vælg festivaler i appen nu: flueben pr. festival → udfyldt tilmeldingsmail; festivalsidens knap fører dertil
- [ ] T013 Fredag kl. 17 dansk tid (to UTC-tider + tidszonetjek) og aldrig to udsendelser samme dag
- [ ] T014 Adresse til tilmeldinger i `site.json` (ejeren)

## Senere (kræver Platform-API, 005/006)
- [ ] T020 `POST /subscribe` med dobbelt opt-in; »Tilmeld« på festivalsiden (FR-001)
- [ ] T021 Afmelding med ét klik pr. festival og samlet; sletning ved fuld afmelding (FR-005, FR-006)
- [ ] T022 Genre, dag og scene i mailen, når 002 leverer dem (FR-003)
- [ ] T023 Web push som tilvalg (FR-007)
