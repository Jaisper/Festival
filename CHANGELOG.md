# Changelog

## Ikke udgivet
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
