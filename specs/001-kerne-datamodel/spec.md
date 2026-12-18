# Feature 001 – Kerne: datamodel og festivalkonfiguration

**Status**: I gang · **Oprettet**: 2026-12-18 · **Constitution**: 1.0.0 (I, II, VI, IX)

## Formål
Én fælles datamodel for alle festivaler, så en ny festival er konfiguration og data – ikke ny kode.
Erstatter de hardcodede `CACHED_LINEUP`-objekter i CopenHell- og Roskilde-repoerne.

## Brugerscenarier
1. Som udvikler tilføjer jeg en festival ved at oprette `festivals/<id>/config.json` og køre `npm run build`.
2. Som bruger ser jeg samme kunstner genkendt på tværs af festivaler (samme Spotify-ID).

## Krav
- **FR-001** Festival-config valideres mod `schemas/festival.schema.json` (id, navn, monogram, by, links, edition, tema).
- **FR-002** Tema indeholder brand, onBrand, bg, surface, text, muted, accent, onAccent, highlight og kilde.
- **FR-003** Usikre værdier markeres `verify: true` og vises som »afventer bekræftelse« i appen.
- **FR-004** Lineup-data følger `schemas/lineup.schema.json` (Artist, Performance – se data-model.md).
- **FR-005** Kunstner-ID er en stabil slug; dublet-kunstnere samles via `spotifyId`.
- **FR-006** `Performance.firstSeen` sættes første gang pipelinen ser en optræden og ændres aldrig (bruges af 003).
- **FR-007** Natlige optrædener (00:00–05:59) hører til festivaldagen før midnat og sorteres efter 23:59. Kilderne
  angiver allerede festivaldagen (01:00 fredag = fredag nat), så `day` er festivaldagen; `effectiveDay` bruges kun,
  hvis en kilde giver kalenderdatoer.

## Succeskriterier
- Alle configs og genererede filer består schema-validering i CI.
- 2026-lineups fra CopenHell og Roskilde kan konverteres til det nye format uden tab (test med fixture).

## Uden for scope
Brugerdata (planer, lister, abonnementer) – se 004, 005 og 003.
