# AI-Worker – fælles Groq-nøgle (spec 006, T010)

Workeren lader alle besøgende bruge AI-anbefalingerne uden egen nøgle. Nøglen ligger kun som secret i Cloudflare –
aldrig i repoet eller appen. Workeren læser festival og program fra sitets egne datafiler og bruger samme prompt og
validering som appen (`app/js/recommend.js`): kun kunstnere fra programmet.

Værn: kun kald fra sitet (`ALLOWED_ORIGINS`), lille JSON-body, 6 kald pr. minut pr. besøgende (`LIMITER`; IP'en bruges
kun som tæller-nøgle og gemmes ikke), og ens forespørgsler besvares fra cache i 6 timer. Groqs eget gratis-loft er det
samlede loft – rammes det, får brugerne »den fælles nøgle har travlt« og kan bruge deres egen nøgle.

## Opsætning (én gang, ca. 10 min – alt foregår i browseren)
1. **Cloudflare-konto**: opret en gratis konto på dash.cloudflare.com. Åbn **Workers & Pages** én gang, så kontoen får
   sit workers.dev-underdomæne (vælg et navn, hvis den spørger).
2. **Account ID**: står i højre side under **Workers & Pages** (eller på kontoens oversigt) – kopiér det.
3. **API-token**: profilikonet øverst til højre → **My Profile** → **API Tokens** → **Create Token** → skabelonen
   **Edit Cloudflare Workers** → *Use template*. Under *Account Resources* vælg din konto, under *Zone Resources*
   »All zones« (eller fjern linjen) → **Continue to summary** → **Create Token**. Kopiér tokenet (vises kun én gang).
4. **GitHub-secrets** (repoet → Settings → Secrets and variables → Actions → *New repository secret*):
   `CLOUDFLARE_API_TOKEN` og `CLOUDFLARE_ACCOUNT_ID`. Valgfrit: `GROQ_WORKER_API_KEY` – en separat Groq-nøgle til
   Workeren; ellers bruges den ugentlige kørsels `GROQ_API_KEY`.
5. **Deploy**: Actions → *Deploy AI-Worker (fælles Groq-nøgle)* → *Run workflow*. Workflowet deployer, lægger
   Groq-nøglen som Worker-secret, skriver adressen i `site.json` og deployer sitet. Senere ændringer i `worker/`
   deployes automatisk.

Slå den fra: tøm `ai.endpoint` i site.json (appen falder tilbage til egen nøgle), eller slet Workeren i Cloudflare.
Test lokalt: `npx wrangler dev` i `worker/` med `GROQ_API_KEY=…` i `worker/.dev.vars` (ignoreret af git).
