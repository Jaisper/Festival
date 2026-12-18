# Changelog

## Ikke udgivet
- Forside og arkiv i plakat-stil (ejerens ønske: »mere kant«): smal display-skrift (Anton, OFL, ligger selv i
  `app/fonts/` – ingen tredjepart), solnedgangsglød og korn, skråt bånd med de nyeste navne (står stille ved reduceret
  bevægelse), festivalkort som plakat-fliser med stor nedtælling, monogram-vandmærke og hårde skygger. Motiver fra
  app-ikonet: solskive med året (hvor ikonet har kraniet), teltspidser med flag, lydsøjler, natteblå-til-lilla himmel og
  solnedgangsgradient; »Næste«-vimpel på den førstkommende festival.
- Smukfest: navne fra programsiden via ny adapter `embedded`, der læser programdata inde i siden (felter og filter i
  config – kun »Musik 2027«); scene og tid, når Smukfest lægger dem ud. Dato fra kilden bliver festivaldag (to søndage
  skelnes på datoen); en optræden før kl. 6 hører til aftenen før. Diagnoseværktøjet viser nu ét helt objekt fra siden.
- Forsiden: festivalkortene står før »Ugens nye navne« (ejerens ønske).
- Roskilde: manuel navneliste (`festivals/roskilde/lineup.txt`, adapter `manual`), da siden står bag Cloudflare-captcha
  (fundet med det nye diagnoseværktøj `scripts/probe.mjs`). Ugentlig kørsel fejler ikke længere på Roskilde.
- Nyt app-ikon fra ejeren (`assets/app-icon.png`) – hjemmeskærm, favicon og maskable til Android; festivalernes
  egne monogram-ikoner er uændrede. Forside og arkiv i ikonets farver (natteblå og solnedgangsorange; AA testet),
  også i manifest og statuslinje.
- 003 revision 3: nyhederne får 2–3 sætninger og genrer om hvert nyt navn, AI-sammenfattet (Groq) fra Wikipedia eller festivalens egen side med kilde
  og link – ingen tekst hellere end en forkert; arkiv med alle udgaver (`nyheder/`, eget link pr. udgave, mine/alle).
- 009: søg kunstnere på tværs af alle festivaler (og festivaler på navn/by) fra forsiden; resultat → kunstnerens kort.
- 003 revision 2: ugentlige nyheder direkte i appen i stedet for mail – følg festivaler lokalt, »Ugens nye navne« på
  forsiden med tidligere uger, »Følg« på festivalsiden; udgives fredag kl. 17 dansk tid. Al mailkode fjernet.
- 008: program og dagsplan efter Copenhell-appens model – dage, kolonne pr. scene, tidslinje, Min plan med deling;
  Copenhell og Roskilde 2026 konverteret fra de gamle apps og vist, indtil 2027 er annonceret.
- 001 T005–T007: `lineup.schema.json`, konvertering fra `CACHED_LINEUP`, tests.
- 007: Tinderbox, NorthSide og Distortion tilføjet (constitution 1.1.0) – datoer og farver afventer bekræftelse.
- Lineup-kilde i festival-config og adapter `links`; `lineup.json` med bevaret `firstSeen`, baseline og sikkerhedsnet.
- Tests for adapter, merge og sikkerhedsnet.

## 0.1.0 – 2026-12-18
- Repo oprettet spec-drevet (Spec Kit): constitution 1.0.0 og specs 001–006.
- Festivalkonfiguration for Copenhell, Roskilde Festival og Smukfest med egne farver (kontrast testet).
- Statisk PWA: festivalvælger og festivalside pr. festival med eget manifest og hjemmeskærmsikon;
  genveje i app-manifestet; offline-cache.
- Build af data, manifester og festivalsider fra config; tests for schema, kontrast, ikoner og ajour-status.
