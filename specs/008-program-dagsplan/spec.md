# Feature 008 – Program og dagsplan (efter Copenhell-appens model)

**Status**: Implementeret (T001–T006) – afventer test på telefon (T007) · **Oprettet**: 2026-12-18 · **Constitution**: 1.1.0 (I, II, VI, VIII)
**Erstatter**: 004 T010

## Formål
Ejeren foretrækker dagsplanerne fra Jaisper/CopenHell. De bliver modellen for program og egen plan for alle seks
festivaler – generisk, i hver festivals egne farver, uden festivalspecifik kode.

## Det, der skal med fra Copenhell-appen
1. **Én sektion pr. dag**: dagens navn og dato, antal navne og en knap »Tidslinje / Liste«
   (knappen vises kun, når mindst to af dagens navne har spilletid).
2. **Listevisning med en kolonne pr. scene** i festivalens scenerækkefølge; hovedscenen fremhævet i accentfarven.
   Navne sorteres efter spilletid, ellers alfabetisk – og der står, hvilken sortering der gælder.
3. **Tidslinje**: tidsgitter med scener som kolonner, faste kolonneoverskrifter og tider ved siden af, kort i
   længde efter varighed (fra data, ellers en standardlængde pr. scene i config).
4. **Kort pr. navn**: navn (link til festivalens kunstnerside), Spotify-link og 📅 for at lægge navnet i egen plan.
   Kun +-knappen lægger i/fjerner fra plan (ejerens ønske 2026-12-19: et tryk på kortet eller navnet gør ikke).
5. **Natlige optrædener** (00:00–05:59) hører til dagen før (`effectiveDay`, 001 FR-007).
6. **»Scene annonceres senere«** under dagen og **»Dag annonceres senere«** til sidst for navne uden dag.
7. **Min plan**: tæller (»📅 Min plan: 5 navne«), gemt lokalt pr. festival og år, og **Del plan** som tekst
   (Web Share, ellers kopiér): dag for dag, sorteret efter tid, `tid navn (scene)`.

## Krav
- **FR-001** Data fra `app/data/<id>/<år>/lineup.json` (001/002). Ingen hardcodet lineup.
- **FR-002** Dage (nøgle, navn, dato) og scener (id, navn, rækkefølge, standardvarighed) i `lineup.json` pr. år
  (de skifter fra år til år). Uden tid: standardlængde 60 min, medmindre scenen angiver andet.
- **FR-008** Findes årets program ikke endnu, vises seneste år med en tydelig besked (`?year=` vælger år).
- **FR-003** Planen gemmes kun lokalt (`localStorage`, nøgle pr. festival og år) – ingen konti (constitution IV).
- **FR-004** Virker offline, når data er hentet (constitution VIII).
- **FR-005** Mobil først: på smalle skærme vises scenerne som vandrette faner eller kan scrolles sidelæns; tidslinjen
  kan scrolles med fast tidskolonne.
- **FR-006** Kontrast i alle tilstande (valgt, i plan) overholder WCAG AA i hver festivals tema.

## Uden for scope
AI-anbefalinger (006) og deling af favoritlister med signatur (005) – kortene skal dog have plads til markeringer fra 006.
