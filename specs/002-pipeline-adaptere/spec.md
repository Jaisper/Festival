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

## Revision – Spotify-adapter (ejerens ønske, 2026-12-19)
Roskildes side afviser automatiske opslag (captcha), og Wikipedia har ingen 2027-liste. Festivalen har en officiel
line-up-playliste på Spotify.
- **FR-007** Adapter `spotify`: festivalens egen playliste via Spotifys officielle Web API (client credentials, kun
  offentlige playlister). Første kunstner pr. nummer = én optræden; medvirkende tælles ikke.
- **FR-008** Kun playlisten fra festivalens egen konto (`lineup.owner`) læses (constitution II); mangler `owner`,
  fejler kørslen og skriver ejer-id'et i loggen, så det kan bekræftes.
- **FR-009** Den manuelle liste (`lineup.file`) flettes ind; den vinder på stavning og link.
- **FR-010** Nøgler kun som GitHub-secrets (`SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`); uden dem bruges kun den
  manuelle liste. Sikkerhedsnettet (FR-004) gælder også her.

Constitution Check: I (ingen festival i koden – playliste og ejer er config), II (kun festivalens egen playliste),
IV (kun kunstnernavne læses), VII (officielt API, intet omgås; én kørsel om ugen). Test: `tests/pipeline.test.mjs`.
- **FR-011** Kontrol-playliste (`lineup.check`, alle adaptere): navne på playlisten, som kilden ikke har, skrives som
  advarsel i kørslen – de tilføjes aldrig (II). Copenhell bruger en fan-playliste som kontrol efter ejerens valg.
- **FR-012** Håndholdt liste (`lineup.file`) flettes ind for alle kilder i `lineup.mjs` (kilden vinder på stavning/link).
