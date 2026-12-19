# Plan – feature 006, revision 1 (BYOK)

## Constitution Check
- **I Festival som data**: ingen festivalnavne i koden; genrer udledes af lineup-data. Testet af eksisterende test.
- **II Ingen opdigtede fakta**: modellen vælger kun blandt lineup-id'er; ukendte fjernes (FR-003/015); prompten forbyder
  opdigtede fakta; begrundelser vises som AI-formuleret og kan tage fejl.
- **III Statisk først**: ingen server; kaldet går direkte fra browseren til Groq med brugerens egen nøgle (FR-007).
  Worker-vejen (FR-001/005) venter på Cloudflare.
- **IV Dataminimering**: prompten indeholder kun valgte bands, genrer og egne kunstnere; nøgle og valg gemmes kun lokalt.
- **VI Identitet/kontrast**: farver fra festivalens tema via `--time`/`--pop` (kontrasttestet).

## Opbygning
- `app/js/recommend.js` (uden DOM): `genreOptions`, `ownFavorites`, `buildMessages`, `parseRecommendations`, `askGroq`.
- `app/js/recommend-view.js`: ♡-tilstand (`createLikes`) og sektionen under programmet.
- `app/js/program.js`: ♡-knap og `data-artist` på kort; `schedule.js` giver `artistId` med.
- Tests: `tests/recommend.test.mjs`.

## Revision 2 – fælles nøgle (FR-016–019)
Constitution Check:
- **I** Workeren kender ingen festival ved navn; festival og lineup læses fra sitets datafiler.
- **II** Samme prompt og id-validering som appen (`recommend.js` deles), og appen validerer svaret igen.
- **III** Sitet er stadig statisk; Workeren er det planlagte lag til den delte nøgle og er valgfri (`ai.endpoint`).
- **IV** Kun id'er og korte tekster sendes (`cleanRequest`); IP bruges kun af rate limit og gemmes ikke; nøglen kun i secrets.
- **VII** Workeren henter kun sitets egne filer.

Opbygning: `app/js/ai-key.js` (fælles nøgle-indstilling, bruges på forsiden og festivalsiderne), `cleanRequest`/`askWorker`
i `recommend.js`, `worker/index.mjs` + `wrangler.toml` + `README.md` (opsætning), `site.json` → `ai.endpoint`.
Tests: `tests/worker.test.mjs`.
