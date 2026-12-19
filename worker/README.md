# AI-Worker – fælles Groq-nøgle (spec 006, T010)

Workeren lader alle besøgende bruge AI-anbefalingerne uden egen nøgle. Nøglen ligger kun som secret i Cloudflare –
aldrig i repoet eller appen. Workeren læser festival og program fra sitets egne datafiler og bruger samme prompt og
validering som appen (`app/js/recommend.js`): kun kunstnere fra programmet.

Værn: kun kald fra sitet (`ALLOWED_ORIGINS`), lille JSON-body, 6 kald pr. minut pr. besøgende (`LIMITER`; IP'en bruges
kun som tæller-nøgle og gemmes ikke), og ens forespørgsler besvares fra cache i 6 timer. Groqs eget gratis-loft er det
samlede loft – rammes det, får brugerne »den fælles nøgle har travlt« og kan bruge deres egen nøgle.

## Opsætning (én gang, ca. 10 min)
1. Opret en gratis konto på dash.cloudflare.com.
2. Lav en **ny** Groq-nøgle til Workeren på console.groq.com (så den kan slettes uafhængigt af de andre).
3. Fra repoets rod:
   ```bash
   cd worker
   npx wrangler login                      # åbner browseren
   npx wrangler secret put GROQ_API_KEY    # indsæt nøglen, når den spørger – ikke i chat eller filer
   npx wrangler deploy                     # udskriver adressen, fx https://festival-ai.<navn>.workers.dev
   ```
4. Sæt adressen i `site.json` → `"ai": { "endpoint": "https://festival-ai.<navn>.workers.dev" }`, kør `npm run build`
   og commit. Så bruger appen den fælles nøgle, når besøgende ikke selv har en.

Slå den fra: tøm `ai.endpoint` igen (appen falder tilbage til egen nøgle), eller slet nøglen hos Groq.
Test lokalt: `npx wrangler dev` med `GROQ_API_KEY=…` i `worker/.dev.vars` (ignoreret af git).
