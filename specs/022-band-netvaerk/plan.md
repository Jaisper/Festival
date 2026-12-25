# Plan – 022 Band-netværk

## Constitution Check (1.4.0)
- **I** `bandMap` i config, ingen festivalnavne i koden. ✔  **II** Kun lyttedata med kilde; tvetydige navne udelades. ✔
- **III** Statisk fil fra pipelinen. ✔  **IV** Intet sendes fra siden; AI'en får kun navne fra programmet. ✔
- **V** Egen canvas-tegning, ingen biblioteker. ✔  **VI** Liste-alternativ, fokus og kontrast via temaet. ✔
- **VII** Høfligt mod kilderne: ét kald pr. sekund, cache i `cache/listenbrainz.json`, genforsøg ved 429/503. ✔
- **VIII** Siden og js i SW-skallen. ✔  **IX** `relate`, `layout3d`, `neighbours`, `project`, `listeningHints` testes. ✔

## Design
- `scripts/related.mjs`: MusicBrainz-søgning → MBID; ListenBrainz similar-artists → `relate()` → `related.json`.
- `app/js/network.js` (DOM-fri): `layout3d` (seedet kraftlayout i kuben), `neighbours`, `project`, `CUBE_EDGES`.
- `app/js/band-net-app.js` + `app/netvaerk/index.html`: canvas, pointer-drej/knib-zoom/hjul, tryk vælger nærmeste.
- `recommend.js`: `listeningHints()` + `buildMessages({ related })`; Workeren henter `related.json`, når `bandMap`.
