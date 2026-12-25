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


### Layout-indstilling
`LAYOUT` i `net-model.js` (genre-træk 0,1; direkte kanter først; 6 layout-kanter pr. navn) er valgt ved en
parameter-gennemgang på regressionsdata (genre-træk 0,03–0,4, dæmpning, antal kanter, afledt vægt). Forskellene var
ofte inden for støjen ved ~25–55 direkte par pr. festival; den valgte indstilling er den mest balancerede på begge
festivaler, ikke den bedste på én måling.

## Før/efter (2026-12-25)
Samme indfrosne input (`tests/fixtures/network/*-2027.json`): før = koden på `main` (v1-relationer og -layout), efter = v2.
Referencen for naboskab er den direkte lyttestyrke fra listerne selv, uafhængig af begge modeller. Grupper = v2's
festival-tilpassede grupper (Copenhell: metal-undergenrer). Plausible/usandsynlige par: `tests/fixtures/network/pairs.json`.
Gentag: `node scripts/network-metrics.mjs tests/fixtures/network/*-2027.json` (v2) – før-tallene kræver koden fra `main`.

| Festival | Måling | Før (main) | Efter (v2) |
|---|---|---|---|
| copenhell | links (direkte/afledte) | 264 (55/209) | 185 (55/130) |
| copenhell | max grad (hub-koncentration) | 26 | 21 |
| copenhell | placerede navne | 52 | 51 |
| copenhell | naboskabsbevarelse NP@5 ↑ | 0.33 | 0.52 |
| copenhell | Spearman styrke↔afstand ↓ | -0.23 | -0.56 |
| copenhell | silhuet, festivalens grupper ↑ | -0.11 | 0.00 |
| copenhell | silhuet, familier ↑ | -0.03 | 0.09 |
| copenhell | genre-løft k=3 (1 = tilfældigt) ↑ | 2.51 | 3.09 |
| copenhell | stabilitet (−10 % navne) ↓ | 0.85 | 0.41 |
| copenhell | etiketter / overlap, iPad | 6 / 0 | 10 / 0 |
| copenhell | etiketter / overlap, iPhone | 6 / 1 | 5 / 0 |
| copenhell | par: værste plausible / nærmeste usandsynlige (percentil) | 0.07 / 0.44 | 0.02 / 0.60 |
| copenhell | layout-tid i Node (ms) | 126 | 128 |
| roskilde | links (direkte/afledte) | 77 (25/52) | 117 (25/92) |
| roskilde | max grad (hub-koncentration) | 15 | 17 |
| roskilde | placerede navne | 37 | 37 |
| roskilde | naboskabsbevarelse NP@5 ↑ | 0.34 | 0.55 |
| roskilde | Spearman styrke↔afstand ↓ | -0.54 | -0.36 |
| roskilde | silhuet, festivalens grupper ↑ | 0.01 | 0.12 |
| roskilde | silhuet, familier ↑ | 0.01 | 0.12 |
| roskilde | genre-løft k=3 (1 = tilfældigt) ↑ | 2.37 | 3.11 |
| roskilde | stabilitet (−10 % navne) ↓ | 0.88 | 0.50 |
| roskilde | etiketter / overlap, iPad | 9 / 1 | 9 / 0 |
| roskilde | etiketter / overlap, iPhone | 9 / 2 | 7 / 0 |
| roskilde | par: værste plausible / nærmeste usandsynlige (percentil) | 0.35 / 0.31 | 0.17 / 0.33 |
| roskilde | layout-tid i Node (ms) | 47 | 56 |

**Mobil** (Playwright, iPhone 13, CPU × 4, `netvaerk/`): klar til tegning 1131 → 930 ms (Copenhell), 774 → 821 ms
(Roskilde); tegning pr. frame median 1,6 → 2,1 ms og 95-percentil 3,3 → 3,5 ms (Copenhell), 2,8 → 4,1 ms (Roskilde) – langt under
16 ms. Layout alene i browseren: 369 ms (Copenhell) og 277 ms (Roskilde) med CPU × 4.

**Største ændringer i relationer**: Angel Dust – Judas Priest 0,81 → 0,40 (lille kunstner pustet op af egen
topscore), Amon Amarth – CROCELL 0,68 → 0,16, Caroline Polachek – Kelsey Lu 1,00 → 0,39, Pond – Tame Impala
1,00 → 0,66 (stadig blandt de stærkeste, men ikke længere »perfekt«).

### Læsning og kendte begrænsninger
- Naboskab (+0,19/+0,21), stabilitet (−52 %/−43 %), genre-løft og etiketter uden overlap er klart bedre begge steder.
- Roskildes rang-korrelation styrke↔afstand er svækket (−0,54 → −0,36): genregrupperne trækker nogle stærke par på
  tværs af genre (Billie Eilish – Tame Impala, Denzel Curry – Thundercat) lidt fra hinanden. Det er prisen for
  genreorganiseringen; dæmpningen (× (1 − 0,75·w)) begrænser den, og naboskabsbevarelsen er alligevel steget.
- Silhuetten for Copenhells fine metal-grupper er ≈ 0: undergenrerne overlapper i lytning (samme publikum). Det
  lokale genre-løft (3,1× tilfældigt) viser, at de nærmeste naboer oftest deler gruppe.
- Identitet: 24 navne kunne ikke genbekræftes pga. MusicBrainz 503 og beholder sidst kendte id; de prøves igen i den
  ugentlige kørsel. Fire Roskilde-navne (bed, Kundo, Picture, Rigmor) er flertydige; kandidaterne gemmes i cachen, og
  ejeren kan afgøre dem med `bandMapIdentities`.
- Ordbogen skal udvides, når nye genrer dukker op; ukendte genrenavne tælles ikke med (vises i dækningen).

## v3 – plan (FR-022…FR-026)
**Constitution Check:** uændret – ingen nye kilder, data eller afhængigheder; alt beregnes i browseren af de samme
filer (III, V, VIII); ingen festivalnavne i koden (I); tests på rigtige data (IX); knapper og lister som før (VI).

- **Ny modul `app/js/net-views.js`** (uden DOM, testbar): `genreLayout`, `artistLayout`, `discoveryLayout`,
  `createState`/`update` (tilstand og kamera pr. visning) og `buildScene` (noder, kanter, grupper, som siden tegner).
  Datamodellen (`net-model.js`) og tegneprimitiverne (`project`, `bubbleRadius`, `placeLabels`) deles; koordinaterne
  deles ikke. `model.pos` (v2-layoutet) bruges ikke længere til tegning, men beholdes til målingerne fra v2.
- **Genrekort:** klyngecentre jævnt på en kugle (Fibonacci) i nøgleorden – undergenrer af samme familie får nabopladser –
  og skubbes fra hinanden til afstand ≥ 1,8 × summen af radierne; inden for en klynge en lille kraftsimulering, hvor
  genre-lighed trækker sammen. Klyngens radius vokser med √antal. Gruppenavne centreret over klyngen og placeret før
  bandnavne (også på mobil). Valg i andre visninger indgår ikke i genrekortets input.
- **Kunstner:** relevans = styrke × tillid (afledt × 0,8); de 5 bedste og op til 15, så længe de er mindst ¼ så relevante
  som den bedste. Radius = 0,22 + 0,68·(1 − w/wmax); retninger jævnt på en kugle, sorteret efter genregruppe, så samme
  farve ligger side om side.
- **Min opdagelse:** valgene på en indre ring (r ≈ 0,32), forslagene på r = 0,55–0,9 (bedre = tættere), hver i sin
  retning og drejet mod de valg, der begrunder den.
- **Kamera:** ét pr. visning, huskes ved skift; nyt centrum nulstiller Kunstner-kameraet. Auto-drej som før (stopper ved
  første berøring og starter ikke selv igen).

**Afvejninger:** Genrekortet er tydeligt opdelt, men viser ikke længere lytte-nærhed mellem bands – det er Kunstner-
visningens opgave (forbindelserne kan slås til). Fibonacci-placering af klynger er deterministisk og stabil, men ikke
optimeret efter, hvilke genrer der lyttes til sammen. Radial-layoutet viser kun centrets egne naboer, ikke naboernes
indbyrdes forbindelser.

**Validering (2026-12-25):** `tests/network-views.test.mjs` (13 tests): forskellige koordinater mellem visningerne og
i forhold til v2-layoutet; genrekortet identisk før og efter valg af bands; ingen kanter som standard; et filter dæmper,
men flytter ikke; hvert band nærmere egen klynges centrum end nogen anden (Copenhell ≥ 5 metal-klynger); 1–15 naboer
for hvert band med lyttedata og radius faldende med styrken; forslag kun fra valg og placeret uden for dem. Browser:
iPhone 13 og iPad Pro 11, begge festivaler, alle tre visninger, ingen fejl; tegning ≈ 2 ms pr. frame (iPhone, CPU × 4).
