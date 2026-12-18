# Tasks – feature 001

- [X] T001 Repo-struktur, constitution, CLAUDE.md, README
- [X] T002 `schemas/festival.schema.json` + afhængighedsfri validator (`scripts/lib.mjs`)
- [X] T003 Configs for copenhell, roskilde, smukfest
- [X] T004 `scripts/build.mjs` genererer `app/data/festivals.json` + `--check` i test
- [ ] T005 `schemas/lineup.schema.json` (Stage, Artist, Performance)
- [ ] T006 Konverteringsscript fra `CACHED_LINEUP` (CopenHell/Roskilde 2026) → fixture i `tests/fixtures/`
- [ ] T007 Test: fixture består schema; natlige optrædener får korrekt `effectiveDay`
- [ ] T008 Bekræft Copenhell- og Smukfest-datoer mod festivalernes egne sider; sæt `verify: false`
