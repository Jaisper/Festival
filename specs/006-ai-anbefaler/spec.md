# Feature 006 – AI-anbefaler

**Status**: Planlagt · **Oprettet**: 2026-12-18 · **Constitution**: 1.0.0 (II, III, IV)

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
- **FR-006** Model: GPT-OSS 120B via Groq med fallback til Llama 3.3 70B (som i CopenHell/Roskilde-apps).
- **FR-007** BYOK (egen Groq-nøgle) bevares som fallback-indstilling.
