# Tasks – feature 006

## Revision 1 – egen nøgle (BYOK)
- [X] T001 `recommend.js`: genrer fra lineup, prompt, validering af svar, Groq med 429-vent og fallback + tests
- [X] T002 ♡ på programkort (`program.js`), `artistId` på programpunkter (`schedule.js`)
- [X] T003 Sektionen »AI-anbefalinger«: genrer, egne favoritter, nøgle, resultatliste, markering i programmet
- [X] T004 Styling efter den gamle app (guld top 10, genreknapper), service worker v9
- [X] T005 CHANGELOG, CLAUDE.md

## Revision 2 – fælles nøgle
- [X] T010 Worker med nøgle i Worker-secrets, origin-tjek, rate limit og cache (FR-001, FR-005, FR-017, FR-019) + tests
- [X] T011 Appen bruger Workeren, når `ai.endpoint` er sat; egen nøgle går forud (FR-018)
- [X] T012 Nøgle-indstilling på forsiden, fælles for alle festivaler (FR-016); service worker v10
- [X] T013a Workflow `worker.yml`: deploy via Cloudflare API-token, Groq-nøgle som Worker-secret, adressen i `site.json`
- [ ] T013b Ejeren: Cloudflare-konto, API-token og account ID som GitHub-secrets, kør workflowet (worker/README.md)
