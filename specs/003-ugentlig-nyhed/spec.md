# Feature 003 – Ugentlige nyheder om nye kunstnere

**Status**: Revision 3 – nyheder i appen med AI-tekst om kunstnerne og arkiv · **Oprettet**: 2026-12-18
**Constitution**: 1.1.0 (II, III, IV, VIII)

## Formål
Hver fredag kl. 17 (dansk tid) samler appen ugens nye navne pr. festival. Brugeren følger de festivaler, de vil,
direkte i appen og får – når Platform-API er klar – en push-besked, når ugens nyheder er udkommet.

## Ændring fra revision 1
Ejeren har droppet nyhedsbrev på mail: ingen e-mailadresser, ingen modtagerliste, ingen mailtjeneste. Det fjerner
den manuelle tilmelding og al persondata fra løsningen (constitution IV).

## Brugerscenarier
1. Jeg trykker »Følg« på Copenhell og Roskilde. Valget gemmes kun på min telefon.
2. Fredag kl. 17 står »Nyt i uge 2« øverst på forsiden med ugens nye navne for de festivaler, jeg følger – grupperet
   pr. festival i festivalens farver. Et tryk på et navn åbner kunstnerens kort i programmet.
3. Jeg kan bladre tilbage i tidligere uger.
4. (Del 2) Jeg slår push til og får en besked fredag kl. 17: »4 nye navne: Copenhell (3), Roskilde (1)«.

## Krav
- **FR-001** Følg/stop med at følge pr. festival i appen (forside og festivalside); gemt lokalt, ingen konto.
- **FR-002** Ugentligt job fredag kl. 17 dansk tid (starter GitHub for sent, udgiver første kørsel inden midnat; 2026-12-27) samler `Performance` med `firstSeen` efter sidste udgave
  (ellers de seneste 7 dage); første hentning af en udgave (baseline) vises i sin egen uge som »annonceret indtil nu« (ændret 2026-12-18: ejeren
  vil se navnene, festivalen allerede har annonceret). Aldrig to udgaver samme dag.
- **FR-003** En udgave viser pr. navn: kunstner, dag/tid/scene (hvis kendt), Spotify-link og link til kortet i appen.
- **FR-004** Uger uden nye navne: ingen udgave.
- **FR-005** Udgaver er statiske filer (`app/data/news/`), så de virker offline, når de er hentet (VIII).
- **FR-006** Følger man ingen festivaler, vises alle festivaler med en opfordring til at vælge.
- **FR-007** (Del 2, kræver Platform-API) Push-besked, når en udgave er udkommet, til dem, der har slået det til –
  kun for de festivaler, de følger. Gemmes pr. telefon: push-adresse og festival-ID'er. Intet andet.

## Revision 3 (2026-12-18): AI-tekst og arkiv
Ejeren vil have nyhederne »beefet op« med tekst om kunstnerne og et arkiv over alle udgaver.

- **FR-008** Hvert nyt navn får, når kilden tillader det, 2–3 sætninger på dansk om kunstneren og op til tre genrer.
  Teksten skrives af en sprogmodel (Groq, som 006) **kun** ud fra en navngiven, gratis kilde – kunstnerens
  Wikipedia-artikel (fundet via Wikidata) eller festivalens egen kunstnerside; genrer fra Wikidata/MusicBrainz – og vises
  med »AI-sammenfattet fra Wikipedia« (eller »… fra festivalens side«) og link til kilden (constitution II).
  *Ændret 2026-12-18: Last.fm droppet (betaling); ejeren valgte Wikipedia, MusicBrainz og festivalens side.*
- **FR-009** Ingen tekst hellere end en forkert: mangler kilden, er den tynd, matcher navnet ikke, eller er det en
  side for flere kunstnere med samme navn, vises kun navnet. Svaret afvises, hvis det nævner årstal, der ikke står i
  kilden, indeholder links eller er for langt.
- **FR-010** Teksten gemmes på kunstneren i `lineup.json` (`description`, `descriptionSource`, `descriptionUrl`,
  `genres`) og genbruges; den genereres kun for nye navne (og et begrænset antal ældre pr. kørsel).
- **FR-011** Arkiv: en side med alle udgaver nogensinde, nyeste først, grupperet pr. måned; hver udgave har sit eget
  link (`nyheder/?dato=ÅÅÅÅ-MM-DD`) og kan vises for »mine festivaler« eller alle. Udgaver slettes aldrig.

## Åbne punkter
- [X] Ugedag og klokkeslæt: fredag kl. 17 (dansk tid)
- [ ] Del 2: Cloudflare-konto og API-token (ejeren)
- [X] Secret `GROQ_API_KEY` i GitHub (ejeren) – uden den udkommer nyhederne uden AI-tekst
