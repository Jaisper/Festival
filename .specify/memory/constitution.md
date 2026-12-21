# Festival Platform – Constitution

Gælder for al specifikation, planlægning og implementering i dette repo.

## Kerneprincipper

### I. Festival som data
Festivaler, datoer, scener, farver, ikoner og adaptere ligger i `festivals/<id>/config.json`.
App-koden indeholder ingen festivalspecifik logik. En ny festival er en ny mappe – ikke ny kode
i `app/`.

### II. Ingen opdigtede fakta
Kunstnere, spilletider og beskrivelser kommer fra navngivne kilder (festivalens side, Spotify,
Last.fm). AI rangerer og formulerer, men appen viser kun kunstnere, der findes i lineup.
Afvigelser testes.
Rygter (specs/011) må vises, når de er citeret: overskriftens egen ordlyd, kilde, dato og link, tydeligt mærket
»ikke bekræftet«. Appen formulerer aldrig selv et rygte, og AI bruges ikke til rygter.

### III. Statisk først
Appen læser statiske filer fra GitHub Pages. Platform-API (Cloudflare Worker) bruges kun til
det, der kræver delt tilstand: favoritlister, nyhedsabonnementer og AI-nøglen.

### IV. Dataminimering
Ingen brugerkonti. E-mail gemmes kun med dobbelt opt-in og slettes ved afmelding. Favoritlister
er ulistede og kan slettes af ejeren. Ingen persondata i logs eller prompts.

### V. Ejerskab via signatur
Kun ejerens nøgle kan ændre en favoritliste. Platform-API verificerer signaturen på hver version;
appen viser navn og fingeraftryk.

### VI. Festivalens egen identitet
Hver festival vises i sine egne farver (fx Copenhell sort, Roskilde orange). Farverne er
konfiguration og skal overholde WCAG AA: brødtekst mindst 4,5:1, store overskrifter mindst 3:1
(testes).
Undtagelse: ejeren kan vælge festivalens egne, officielle farver, selv om de ikke når AA. Det skrives
i festivalens tema (`contrastException` med begrundelse), og kontrasten skal stadig være mindst 2,5:1
(testes). Alle andre festivaler følger AA.

### VII. Hensynsfuld indsamling
Scraping sker med lav frekvens, kun i festivalvinduet og kun af faktadata (navn, scene, tid).
Der linkes altid tilbage til festivalens egen side. Ingen kopiering af billeder eller tekster.
Undtagelse: overskrifter fra officielle RSS-feeds må gemmes med link til artiklen – kun titel, dato og link,
aldrig brødtekst eller billeder – når robots.txt tillader det, med navngiven user-agent og højst én gang om dagen.

### VIII. Offline på pladsen
Program og egen plan virker uden net, når de først er hentet. Hver festival kan lægges som sit
eget ikon på hjemmeskærmen.

### IX. Testdisciplin
Konfigurationer valideres mod `schemas/`. Genererede filer (`app/data`, `app/f/*`) testes for at
være ajour med konfigurationen. Adaptere testes mod gemte sider (fixtures).

## Rammer
- Scope nu: Roskilde Festival, Smukfest, Tinderbox, NorthSide, Copenhell, Distortion (specs/007) og Heartland (specs/012).
  Flere festivaler kræver en ny feature-spec.
- Sprog: brugertekst på dansk; kode og identifikatorer på engelsk.
- Frontend: vanilla JS i ES-moduler, ingen build-trin, ingen frameworks.
- Pipeline og scripts: Node ≥ 20, færrest mulige afhængigheder. Ikoner genereres med Python/Pillow.
- Hemmeligheder kun i GitHub Secrets / Worker-secrets, aldrig i repo.
- Usikre fakta (datoer fra aggregatorer, farver uden kilde) markeres `"verify": true`.

## Governance
Constitution går forud for øvrige konventioner. Ændringer kræver begrundelse i PR og
versionsbump nedenfor.

**Version**: 1.4.0 | **Ratified**: 2026-12-18 | **Last Amended**: 2026-12-21 (1.4.0: VI, undtagelse for festivalens egne
farver – Roskilde; 1.3.0: scope: Heartland, specs/012; 1.2.0: II og VII,
citerede rygter og RSS-overskrifter, specs/011 v3)

- 1.1.0: scope udvidet fra tre til seks festivaler (specs/007).
