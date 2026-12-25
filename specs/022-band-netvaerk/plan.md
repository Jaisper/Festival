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

## v2 – plan (FR-011…FR-021)

### Constitution Check (1.4.0)
- **I** Overrides i `config.json` (`bandMapIdentities`); taksonomien kender genrer, ingen festivaler. ✔
- **II** Intet gættes: flertydige navne udelades, ukendt lyttertal vises som ukendt, afledte relationer mærkes. ✔
- **III/V** Stadig statiske filer og egen canvas-kode, ingen biblioteker. ✔  **IV** Intet sendes fra siden. ✔
- **VI** Knapper til drej/zoom/nulstil, søgning og liste; tilstande med `aria-pressed`; ingen bevægelse ved
  `prefers-reduced-motion`. ✔  **VII** Ét MusicBrainz-kald pr. 1,6 s; validering og genrer i samme opslag. ✔
- **VIII** Nye moduler i SW-skallen. ✔  **IX** Regressionsdata + målinger i tests. ✔

### Moduler
- `scripts/related.mjs` – identitet (`resolveIdentity`, `validateIdentity`), sidst kendte gode data, status, genrer
  med stemmetal, `relate()` v2 (felter pr. par, se FR-014). `related.json` får `schema: 2` og objekt-links.
- `app/js/related-links.js` – `readLinks()` læser både v1 (`[a,b,w,direct]`) og v2; bruges af siden og AI'en
  (lille modul, så Workerens bundt ikke trækker layoutkoden med).
- `app/js/genre-taxonomy.js` – træ, ordbog, `membership()`, `chooseClusters()` (FR-017), `genreSimilarity()`.
- `app/js/network.js` – `layout3d()` v2, `placeLabels()`, `discover()`, `strengthTier()`, `bubbleRadius()` v2.
- `app/js/band-net-app.js` – tre visninger, filtre, søgning, knapper, dækning.
- `scripts/network-metrics.mjs` – målinger (bruges af tests og til før/efter).

### Afvejninger
- **Normalisering √(topA·topB) frem for lyttertal.** Lyttertal (popularity-API) mangler for nogle og måler brugere,
  ikke sessioner; topscoren er samme enhed som scoren og findes altid, når listen findes. Ulempe: kendes kun den ene
  liste, bruges dens top alene (lidt for høj værdi) – markeres med lavere tillid.
- **Noisy-OR frem for max.** Max lod en svag direkte og en stærk afledt evidens tælle som den stærkeste alene og
  skjulte, hvilken der bar relationen. Noisy-OR lægger uafhængig evidens sammen, er monoton og ≤ 1; afledt vejer
  halvt, fordi fælles naboer også fanger ren popularitet. Felterne gemmes, så vægten kan ændres uden nyt kald.
- **k-nærmeste i stedet for fast tærskel.** 0,08 betød noget forskelligt pr. festival (Copenhell 264 links, Roskilde
  45); pr.-navn-top-6 med mindst 3 fælles naboer bevarer lokal struktur og hindrer, at store navne bliver knudepunkt
  for alt.
- **Ordbog frem for ordlighed.** Ukendte genrenavne ignoreres (tælles i dækningen) i stedet for at blive gættet ud fra
  ord; ordbogen skal vedligeholdes, når nye genrer dukker op.
- **Ankre ud fra hash.** Gruppeankre placeres ud fra id'ets hash og skubbes fra hinanden; det giver stabilitet, når
  navne kommer til, men to grupper kan lande tættere, end deres musikalske afstand tilsiger.
- **Genre-træk vs. lyttedata.** Gruppens træk ganges med (1 − 0,75·stærkeste lyttebånd), så stærke lyttebånd vinder;
  genre-placerede navne trækkes fastere og har ingen lytte-kanter.

### Målinger
Se »Før/efter« nederst (udfyldes af `scripts/network-metrics.mjs`).
