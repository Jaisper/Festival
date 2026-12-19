# Feature 006 – AI-anbefaler

**Status**: Revision 1 (BYOK) implementeret · Worker planlagt · **Oprettet**: 2026-12-18 · **Constitution**: 1.1.0 (I, II, III, IV, VI)

## Formål
Personlige forslag ud fra favoritter, genrer og fritekst – uden at brugeren selv skal have en Groq-nøgle, og uden
hallucinerede kunstnere.

## Krav
- **FR-001** Platform-API `POST /recommend` med `{festivalId, year, favoriteArtistIds[], genres[], freeText?}`;
  nøglen ligger kun i Worker-secrets.
- **FR-002** Modellen får lineup som liste af ID + navn + genrer og skal svare med JSON `[{artistId, reason}]`.
- **FR-003** Svar valideres: ukendte `artistId` fjernes; tomt resultat → fejlbesked, ikke gæt.
- **FR-004** Korte kunstnerbeskrivelser genereres i pipelinen (002) ud fra Spotify/Last.fm-data og gemmes med kilde.
- **FR-005** Rate limit pr. IP; identiske forespørgsler caches.
- **FR-006** Model: GPT-OSS 120B via Groq med fallback til GPT-OSS 20B (Llama 3.3 70B er udgået hos Groq).
- **FR-007** BYOK (egen Groq-nøgle) bevares som fallback-indstilling.

## Revision 1 – egen nøgle først (ejerens ønske, 2026-12-19)
Ejeren savner den gamle apps anbefaler. Worker kræver Cloudflare-konto, så BYOK (FR-007) bygges først:
- **FR-010** ♡ på hvert kort i programmet (»kan lide«), gemt lokalt pr. festival og år.
- **FR-011** Genrevalg fra festivalens egen lineup (hyppigste genrer fra pipelinens kilder) – ingen fast genreliste i koden.
- **FR-012** Op til tre egne favoritkunstnere (fritekst).
- **FR-013** Egen Groq-nøgle i denne browser (samme nøgle som den gamle app på samme domæne); sendes kun til Groq.
- **FR-014** Resultat: rangeret liste med dag/scene/tid og begrundelse markeret »AI-begrundelser kan tage fejl«;
  forslagene markeres i programmet, top 10 fremhævet.
- **FR-015** Kun lineup-kunstnere (id-validering), ikke allerede valgte, højst 15; begrundelser uden links/markup.
