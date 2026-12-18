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

## Ugentligt nyhedsbrev (hurtig start, specs/003)
`.github/workflows/newsletter.yml` kører fredag kl. 17 (dansk tid): henter lineup fra festivalernes egne programsider, finder nye navne
siden sidst og sender én mail pr. modtager med nye navne for de festivaler, modtageren følger.

Secrets: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` og `NEWSLETTER_RECIPIENTS` – én linje pr.
modtager:
```
navn@example.com copenhell,roskilde
en@anden.dk smukfest
```
Afprøv uden at sende: *Actions → Ugentligt nyhedsbrev → Run workflow* (dry run er standard), eller lokalt:
```bash
node scripts/lineup.mjs
NEWSLETTER_RECIPIENTS="dig@example.com copenhell" MAIL_FROM=dig@example.com node scripts/newsletter.mjs --dry-run
```
Første kørsel er baseline: navnene derfra regnes ikke som nye.

**Tilmelding:** brugerne vælger festivaler på forsiden (»Ugentlige nyheder«) og sender en udfyldt mail til adressen i
`site.json` (`newsletter.address`). Mailen indeholder fx `festivaler: copenhell,roskilde` – tilføj afsenderen med den
liste som en linje i `NEWSLETTER_RECIPIENTS`. Afmelding og skift kommer som svar på nyhedsmailene.
