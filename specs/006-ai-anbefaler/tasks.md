# Tasks – feature 006

## Revision 1 – egen nøgle (BYOK)
- [X] T001 `recommend.js`: genrer fra lineup, prompt, validering af svar, Groq med 429-vent og fallback + tests
- [X] T002 ♡ på programkort (`program.js`), `artistId` på programpunkter (`schedule.js`)
- [X] T003 Sektionen »AI-anbefalinger«: genrer, egne favoritter, nøgle, resultatliste, markering i programmet
- [X] T004 Styling efter den gamle app (guld top 10, genreknapper), service worker v9
- [X] T005 CHANGELOG, CLAUDE.md

## Senere – platform-API (kræver Cloudflare)
- [ ] T010 Worker `POST /recommend` med nøgle i Worker-secrets, rate limit og cache (FR-001, FR-005)
- [ ] T011 Appen bruger Worker, når den findes; BYOK som fallback
