# Changelog

## Ikke udgivet
- 009: søg kunstnere på tværs af alle festivaler (og festivaler på navn/by) fra forsiden; resultat → kunstnerens kort.
- 003: vælg festivaler til de ugentlige nyheder i appen (udfyldt tilmeldingsmail); udsendelse fredag kl. 17 dansk tid,
  aldrig to gange samme dag.
- 008: program og dagsplan efter Copenhell-appens model – dage, kolonne pr. scene, tidslinje, Min plan med deling;
  Copenhell og Roskilde 2026 konverteret fra de gamle apps og vist, indtil 2027 er annonceret.
- 001 T005–T007: `lineup.schema.json`, konvertering fra `CACHED_LINEUP`, tests.
- 007: Tinderbox, NorthSide og Distortion tilføjet (constitution 1.1.0) – datoer og farver afventer bekræftelse.
- 003 hurtig start: ugentligt nyhedsbrev om nye navne pr. festival i GitHub Actions (modtagere i secret).
- Lineup-kilde i festival-config og adapter `links`; `lineup.json` med bevaret `firstSeen`, baseline og sikkerhedsnet.
- SMTP-klient uden afhængigheder; tests for adapter, merge, mail og SMTP.

## 0.1.0 – 2026-12-18
- Repo oprettet spec-drevet (Spec Kit): constitution 1.0.0 og specs 001–006.
- Festivalkonfiguration for Copenhell, Roskilde Festival og Smukfest med egne farver (kontrast testet).
- Statisk PWA: festivalvælger og festivalside pr. festival med eget manifest og hjemmeskærmsikon;
  genveje i app-manifestet; offline-cache.
- Build af data, manifester og festivalsider fra config; tests for schema, kontrast, ikoner og ajour-status.
