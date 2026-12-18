# Plan – feature 003, revision 2 (nyheder i appen)

**Spec**: [spec.md](spec.md) · **Constitution**: 1.1.0

## Constitution Check
| Princip | Opfyldt ved |
|---|---|
| I Festival som data | Kilder i `festivals/<id>/config.json`; `scripts/` og `app/js` nævner ingen festival (testet) |
| II Ingen opdigtede fakta | Kun navne fra festivalernes egne sider; Spotify-link er en søgning på navnet |
| III Statisk først | Del 1 er rent statisk: udgaver som JSON på GitHub Pages. Platform-API kun til push (del 2) |
| IV Dataminimering | Ingen e-mail, ingen konto. Fulgte festivaler gemmes kun lokalt. Del 2 gemmer push-adresse + festival-ID'er |
| VII Hensynsfuld indsamling | Én hentning pr. festival pr. uge, kun i festivalvinduet |
| VIII Offline | Udgaver hentes network-first og caches af service workeren |
| IX Testdisciplin | Udgave, ingen tom udgave, baseline, dobbeltkørsel, følg-logik og ulæst-markering testes i Node |

## Tekniske valg (del 1)
- `scripts/news.mjs` erstatter `newsletter.mjs`/`smtp.mjs`: skriver `app/data/news/<dato>.json` og
  `app/data/news/index.json` (`lastRun`, liste over udgaver med antal pr. festival).
- `.github/workflows/news.yml` (erstatter `newsletter.yml`): fredag 15:00 og 16:00 UTC + tjek af dansk tid; lineup →
  udgave → build → commit → deploy. Manuel kørsel er dry run som standard.
- `app/js/news.js` (uden DOM): følg-liste i `localStorage`, filtrering pr. fulgte festivaler, ulæst-markering.
  Forsiden viser seneste udgave og tidligere uger; festivalsiden har »Følg«.
- Mail-koden, `site.json`'s adresse og tilmeldingsmailen fjernes.

## Del 2 (push) – når Cloudflare er klar
Cloudflare Worker med KV: `POST /push/subscribe`, `POST /push/unsubscribe`, `POST /push/notify` (kun med secret fra
Actions). VAPID-nøgler: offentlig i `site.json`, privat i Worker-secrets. `news.yml` kalder `/push/notify` efter
udgivelse. iPhone kræver hjemmeskærmsapp (iOS 16.4+).

## Revision 3: AI-tekst og arkiv

### Constitution Check (tillæg)
| Princip | Opfyldt ved |
|---|---|
| II Ingen opdigtede fakta | Modellen får kun Wikipedia-intro eller festivalens kunstnertekst og genrer og skal svare tomt, hvis kilden er utilstrækkelig. Navnetjek, afvisning af flertydige sider, årstalstjek og længdegrænse før noget gemmes. Kilde og link vises altid |
| III Statisk først | Teksten laves i Actions og gemmes i `lineup.json`/udgaven – appen kalder ingen AI |
| IV Dataminimering | Kun kunstnernavne sendes til Wikidata/Wikipedia/MusicBrainz og Groq; ingen brugerdata |
| VII Hensynsfuld indsamling | Få opslag pr. ny kunstner (Wikidata, Wikipedia, evt. MusicBrainz højst 1/s, evt. festivalens side); tekster genbruges; højst 80 kunstnere pr. kørsel; 403 fra festivalen respekteres |
| IX Testdisciplin | Kilderne og Groq testes med falske svar (fetch injiceres); validering og fallback-model testes |

### Tekniske valg
- `scripts/artist-sources.mjs`: Wikidata-søgning → præcis én musiker med navnet (MusicBrainz/Spotify/Discogs-ID eller
  band-klasse; flere = tvetydig) → Wikipedia-intro (dansk hvis lang nok, ellers engelsk) → ellers festivalens kunstnerside
  (afsnit, der nævner kunstneren). Genrer: Wikidata P136, ellers MusicBrainz.
- `scripts/enrich.mjs`: kilde → Groq chat completions (JSON-svar) med
  `openai/gpt-oss-120b` og fallback `openai/gpt-oss-20b` (`llama-3.3-70b-versatile` er fjernet hos Groq); ved 429 ventes
  som Groq beder om (højst 60 s) og prøves igen to gange → validering → gemmes på kunstneren. MusicBrainz-fejl giver
  bare ingen genrer. `--force` i workflowen laver dagens udgave igen med samme navne.
  Uden `GROQ_API_KEY` springes trinnet over (nyhederne udkommer stadig).
- Ældre navne (FR-010): efter ugens nye højst 10 ældre pr. kørsel. Får et navn ingen tekst (ingen side, tynd eller
  tvetydig kilde, afvist svar), markeres det `descriptionChecked: ÅÅÅÅ-MM-DD` og prøves ikke igen; ved nedbrud hos
  kilderne eller Groq markeres intet, så det prøves næste uge.
- `news.mjs` lægger `about`, `genres`, `aboutSource`, `aboutUrl` på hvert navn i udgaven, så arkivet bevarer teksten,
  som den var den uge.
- Arkiv: `app/nyheder/index.html` + `app/js/archive.js` (genbruger visningen fra forsiden, flyttet til `news-view.js`).
  Forsiden viser seneste udgave, fire tidligere uger og link til arkivet.
