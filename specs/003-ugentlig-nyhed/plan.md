# Plan – feature 003 (hurtig start)

**Spec**: [spec.md](spec.md) · **Constitution**: 1.0.0 · **Oprettet**: 2026-12-18

## Omfang
Hurtig start fra spec'en: et ugentligt GitHub Actions-job henter lineup for de tilmeldte festivaler, finder nye navne
og sender én samlet mail pr. modtager – grupperet pr. festival. Modtagere står i et GitHub Secret. Bygger på ideen fra
`copenhell_agent.py` (Jaisper/CopenHell), men generaliseret, så festivalerne er data og ikke kode.

**Ændret 2026-12-18 (ejerens ønske):** man skal kunne vælge festivaler nu, og nyhedsbrevet sendes **fredag kl. 17**
(dansk tid).

- **Valg af festivaler nu, før Platform-API**: forsiden har »Ugentlige nyheder« med et flueben pr. festival.
  »Tilmeld« åbner en udfyldt mail til nyhedsbrevets adresse (`app/data/site.json` ← `site.json`) med de valgte
  festival-ID'er. At mailen kommer fra brugerens egen indbakke, bekræfter adressen (i stedet for dobbelt opt-in, indtil
  T020). Ejeren tilføjer linjen i `NEWSLETTER_RECIPIENTS`. Skift og afmelding sker på samme måde (svar på mailen).
  Festivalsidens »Tilmeld«-knap fører til forsiden med festivalen valgt.
- **Fredag kl. 17**: GitHub-cron kører i UTC, så workflowet planlægges både 15:00 og 16:00 UTC om fredagen og sender
  kun i den kørsel, hvor klokken er 17 i Europe/Copenhagen (sommer- og vintertid). `newsletter.mjs` sender aldrig to
  gange samme dag (`lastSent`). GitHub kan forsinke planlagte kørsler med op til ca. en halv time.

Med i denne omgang: FR-002, FR-003 (uden genre, dag og scene – kilden har dem ikke endnu), FR-004, FR-005
(`List-Unsubscribe` som mailto), FR-006 (kun e-mail og festival-ID'er i secret'et).
Udskudt til Platform-API: FR-001 (tilmelding i appen med dobbelt opt-in), afmelding med ét klik og FR-007 (web push).

## Constitution Check
| Princip | Opfyldt ved |
|---|---|
| I Festival som data | Kilde-URL og mønster for kunstnerlinks ligger i `festivals/<id>/config.json` (`lineup`). Pipeline og mail er generiske; test forbyder festival-ID'er i `scripts/` |
| II Ingen opdigtede fakta | Kun navne, der står som kunstnerlink på festivalens egen side. Spotify-linket er en søgning på navnet (intet gæt på ID). Genre, dag og scene vises kun, når kilden har dem. Uden kilde springes festivalen over (Smukfest) |
| III Statisk først | Lineup skrives som statisk JSON i `app/data/<id>/<år>/lineup.json`. Ingen server; Platform-API først med FR-001 |
| IV Dataminimering | Modtagere kun i `NEWSLETTER_RECIPIENTS` (secret). Logs viser antal, aldrig adresser. Ingen persondata i repo |
| VII Hensynsfuld indsamling | Én hentning pr. festival pr. uge, kun indtil festivalens sidste dag. Kun navn og link gemmes. Mailen linker til festivalens egen kunstnerside |
| IX Testdisciplin | `node --test`: adapter mod HTML-fixtures, merge og `firstSeen`, sikkerhedsnet, mail (gruppering, escaping, ingen tom mail), SMTP mod lokal testserver, schema |

## Tekniske valg
- **Adapter `links`** (`scripts/adapters/links.mjs`): henter `lineup.url` med `fetch` og finder `<a href>`, hvis
  absolutte URL matcher `lineup.artistPath` (regex, gruppe 1 = slug). Navn = linkteksten. Begge festivalers
  kunstnersider har faste URL'er (`copenhell.dk/artist/<slug>/`, `roskilde-festival.dk/program/musik/<slug>`), så det
  er mere robust end `copenhell_agent.py`'s gæt på ord med store bogstaver. Kræver siden JavaScript, skifter 002 til
  Playwright med samme kontrakt.
- **Lineup og `firstSeen`** (`scripts/lineup.mjs`): bevarer `firstSeen` (001 FR-006). Navne, der forsvinder, får
  `status: cancelled` (ikke slettet). Sikkerhedsnet fra 002 FR-004: fjernes over 20 % af kendte navne, skrives intet,
  og jobbet fejler.
- **Første kørsel er baseline**: navnene fra den første hentning er ikke »nye« (ellers ville den første mail
  indeholde hele lineup'et). `lineup.json` får `baseline`-datoen.
- **Hvad er nyt**: `firstSeen` efter sidst sendte nyhedsbrev (`newsletter/state.json`), ellers de seneste 7 dage
  (FR-002). Lineup og state committes først, når mailen er sendt – fejler afsendelsen, findes de samme navne igen
  ved næste kørsel.
- **Mail** (`scripts/newsletter.mjs`): HTML og ren tekst, al tekst escapes. Topbånd i festivalens `brand`/`onBrand`.
  Ingen nye navne for en modtagers festivaler → ingen mail (FR-004).
- **SMTP uden afhængigheder** (`scripts/smtp.mjs`): STARTTLS (587) eller TLS (465), `AUTH PLAIN`. Virker med de
  eksisterende Gmail-secrets fra CopenHell, indtil mailtjenesten er valgt. `--dry-run` skriver mails til `out/`.
- **Modtagerformat**: én linje pr. modtager, `email festival1,festival2`. Ukendte festival-ID'er stopper jobbet.
- **Workflow** `newsletter.yml`: ugentligt via cron plus `workflow_dispatch` med `dry_run`. Committer `app/data/` og
  `newsletter/` til `main`.

## Åbne punkter (beslutninger hos ejeren)
- ~~Ugedag og klokkeslæt~~: besluttet – fredag kl. 17 dansk tid.
- **Adresse til tilmeldinger** (`site.json` → `newsletter.address`): mangler, indtil ejeren vælger den.
- **Mailtjeneste og afsenderdomæne**: indtil videre SMTP via secrets (`SMTP_*`, `MAIL_FROM`). Ved skifte til
  transaktionel tjeneste med EU-data udskiftes kun `smtp.mjs`.
- **Smukfest**: ingen kendt kilde til lineup (`lineup` mangler i config) → springes over med en logbesked.
- **Kilde-URL'er** for Copenhell og Roskilde er `verify: true`, indtil adapterne er testet mod gemte sider.

## Secrets
`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` (fx `Festivalsommer <nyheder@domæne>`),
`NEWSLETTER_RECIPIENTS`.
