# Festival Platform

Én app til de store danske musikfestivaler: program, egen plan, AI-forslag, Spotify-links, deling af
favoritlister (link, QR, NFC) og et ugentligt nyhedsbrev om nye navne. Afløser de separate apps
[CopenHell](https://github.com/Jaisper/CopenHell) og [Roskilde](https://github.com/Jaisper/Roskilde) og bruger
pipeline-mønstret fra [Folkemodet](https://github.com/Jaisper/Folkemodet).

**Festivaler nu:** Roskilde Festival · Smukfest · Tinderbox · NorthSide · Copenhell · Distortion

Hver festival vises i sine egne farver og kan lægges som sit eget ikon på hjemmeskærmen.

## Spec-driven
Projektet følger [GitHub Spec Kit](https://github.com/github/spec-kit)-strukturen:

- [`.specify/memory/constitution.md`](.specify/memory/constitution.md) – ufravigelige principper
- [`specs/001-kerne-datamodel/`](specs/001-kerne-datamodel/) – datamodel, schemas, festivalkonfiguration
- [`specs/002-pipeline-adaptere/`](specs/002-pipeline-adaptere/) – adaptere, daglig diff, festivalvindue
- [`specs/003-ugentlig-nyhed/`](specs/003-ugentlig-nyhed/) – ugentligt nyhedsbrev om nye navne pr. festival
- [`specs/004-pwa-tema-genveje/`](specs/004-pwa-tema-genveje/) – PWA, festivalfarver og hjemmeskærmsikoner pr. festival
- [`specs/005-favoritlister-nfc/`](specs/005-favoritlister-nfc/) – favoritlister med navn, signatur, NFC og QR
- [`specs/006-ai-anbefaler/`](specs/006-ai-anbefaler/) – AI-forslag via Platform-API, valideret mod lineup

Ny funktionalitet starter med en ny `specs/NNN-…/spec.md` – se [CLAUDE.md](CLAUDE.md).

## Kom i gang
```bash
npm run build      # genererer app/data, manifester og festivalsider fra festivals/*/config.json
npm test           # schema, kontrast, ajour-tjek
npm run serve      # http://localhost:8080
```

## Genveje til hjemmeskærmen
- **iPhone/iPad:** åbn festivalens side (fx `…/f/copenhell/`) → Del → *Føj til hjemmeskærm*. Ikonet åbner direkte
  i festivalen, i festivalens farver.
- **Android/desktop Chrome:** knappen *Læg på hjemmeskærm* på festivalens side, eller langt tryk på app-ikonet for
  genveje til alle festivaler.

## Ugentlige nyheder i appen (specs/003)
`.github/workflows/news.yml` kører fredag kl. 17 (dansk tid): henter lineup fra festivalernes egne programsider og
udgiver ugens nye navne som `app/data/news/<dato>.json`. Brugerne følger festivaler direkte i appen – valget gemmes
kun på telefonen. Ingen mail, ingen konti, ingen secrets.

Afprøv uden at udgive: *Actions → Ugentlige nyheder → Run workflow* (dry run er standard), eller lokalt:
```bash
node scripts/lineup.mjs
node scripts/news.mjs --dry-run
```
Hvert nyt navn får 2–3 sætninger og genrer, **AI-sammenfattet** (Groq) kun ud fra en gratis, navngiven kilde:
kunstnerens Wikipedia-artikel (fundet via Wikidata, kun hvis præcis én musiker har navnet), ellers festivalens egen
kunstnerside; genrer fra Wikidata eller MusicBrainz. Kilde og link vises altid; er kilden tynd, tvetydig eller svaret
mistænkeligt, vises kun navnet (`scripts/enrich.mjs`, `scripts/artist-sources.mjs`). Kræver repo-secret `GROQ_API_KEY`;
uden den udkommer nyhederne uden tekst.
Alle udgaver ligger i arkivet `nyheder/` (eget link pr. udgave: `nyheder/?dato=ÅÅÅÅ-MM-DD`).

**Roskilde, NorthSide og Tinderbox**: festivalens officielle Spotify-playliste bestemmer hvem; ejerens projekt
RoskildeProgram udgiver festivalernes officielle program i vores lineup-format og giver dage, scener og tider
(`lineup.program`, `program-daily.yml` hver morgen, specs/010). Navne, der kun står i programfilen, vises med »?«.
Resten af kæden – nyheder, AI-tekst, arkiv – er den samme.

Første hentning af en udgave er baseline: dens navne vises én gang som »annonceret indtil nu«; derefter kun nye. Push-besked, når nyhederne er klar, kræver Platform-API
(Cloudflare Worker) – se `specs/003-ugentlig-nyhed/plan.md`, del 2.
