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
