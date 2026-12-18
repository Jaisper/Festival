# Tasks – feature 001

- [X] T001 Repo-struktur, constitution, CLAUDE.md, README
- [X] T002 `schemas/festival.schema.json` + afhængighedsfri validator (`scripts/lib.mjs`)
- [X] T003 Configs for copenhell, roskilde, smukfest
- [X] T004 `scripts/build.mjs` genererer `app/data/festivals.json` + `--check` i test
- [X] T005 `schemas/lineup.schema.json` (Day, Stage, Artist, Performance)
- [X] T006 Konverteringsscript fra `CACHED_LINEUP` (CopenHell/Roskilde 2026) → `app/data/<id>/2026/lineup.json`
      (bruges som rigtige data i appen og testes mod schemaet)
- [X] T007 Test: lineup-filer består schema; natlige optrædener sorteres på festivaldagen (`tests/program.test.mjs`)
- [ ] T008 Bekræft Copenhell- og Smukfest-datoer mod festivalernes egne sider; sæt `verify: false`
