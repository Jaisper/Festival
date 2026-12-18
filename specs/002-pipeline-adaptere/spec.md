# Feature 002 – Pipeline og adaptere

**Status**: Planlagt · **Oprettet**: 2026-12-18 · **Constitution**: 1.0.0 (II, III, VII, IX)

## Formål
Hent lineup for hver festival i GitHub Actions og udgiv normaliserede JSON-filer. Ingen CORS-proxyer i browseren.
Mønstret er Folkemodet-pipelinen (Playwright, overskriv-strategi, festivalvindue).

## Krav
- **FR-001** Én adapter pr. festival: `festivals/<id>/adapter.mjs` eksporterer `async fetchLineup({ page, edition })`
  og returnerer rå optrædener (navn, url, dag?, scene?, tid?).
- **FR-002** Fælles kode normaliserer til schemaet fra 001, tildeler ID'er, bevarer `firstSeen` og skriver
  `app/data/<id>/<år>/lineup.json` og `app/data/<id>/<år>/changes.json` (nye/ændrede/aflyste siden sidste kørsel).
- **FR-003** Workflow `pipeline.yml` med matrix pr. festival: dagligt kl. 05:00 UTC fra lineup-start til festivalens
  sidste dag, hver time i festivalugen; derefter auto-stop for planlagte kørsler. `workflow_dispatch` virker altid.
- **FR-004** Sikkerhedsnet: hvis en kørsel fjerner mere end 20 % af kendte navne, committes intet, og workflowet fejler
  (GitHub sender mail).
- **FR-005** Adaptere testes mod gemte HTML-sider i `tests/fixtures/<id>/`.
- **FR-006** Kun navn, scene, dag, tid og link gemmes. Ingen billeder eller beskrivelser fra festivalens side.

## Succeskriterier
- Copenhell og Roskilde 2027 opdateres automatisk inden for 24 timer efter en annoncering.
- En ændring i én festivals HTML stopper kun den festival.

## Afhængigheder
001 (schema). 003 bruger `changes.json`.
