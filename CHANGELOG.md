# Changelog

## Ikke udgivet
- Band-netværket: genrekortet viser lytteforbindelserne fra start (kan skjules). SW v83.
- 022 v4: datagrundlaget for band-netværket (FR-027…FR-035). Identitet med evidens (land og genre fra festivalens
  egen tekst – aldrig en navnematchet Wikipedia-tekst) og dom pr. kunstner (verificeret/konsistent/uverificeret/
  konflikt); verificerede rettelser i `data/identity-overrides.json` (Angel Du$t, Atarashii Gakko!, Bloodstain,
  Haywire, Ladrones, Kundo, Rigmor, Picture, bed; G Jones B2B Eprom som fælles optræden). Kanonisk profil pr. MBID i
  `data/artist-profiles.json` (MusicBrainz + Wikidata via MBID). Genrer vægtet efter kilde og specificitet (MusicBrainz,
  Wikidata, festivalens egen tekst, en Wikipedia-tekst bekræftet via Wikidata) med synonymnormalisering; navnebaserede programgenrer kun som sidste
  udvej. Lyttedata fra to tidsvinduer (20 og 5 år) med proveniens; musikalsk lighed (genre) som separat dimension og
  i kunstnerpanelet tydeligt mærket »ikke lyttedata«.
  `scripts/network-quality.mjs` måler målene. `related.json` schema 3 (kun tilføjelser). SW v84.
- Kortmenuen (»⋯«) er en rigtig dropdown: fire rækker med ikon og tekst (Tilføj til plan, Favorit, Spotify,
  Relaterede bands), der svæver over programmet under knappen – intet rykker. Piletaster, Escape og tryk udenfor. SW v80.
- 022 v3: tre ægte forskellige visninger (FR-022…FR-026). Genrekort med eget genre-layout: adskilte, navngivne
  genreklynger (også på mobil), lytteforbindelser skjult som standard. Kunstner: det valgte band i midten og de 5–15
  mest relevante naboer radialt efter lyttestyrke. Min opdagelse: kun dine valg og forslag med begrundelse. Egen
  tilstand og eget kamera pr. visning. SW v79.
- 022 v2: band-netværket gennemarbejdet (spec 022, FR-011…FR-021). Identitet pr. festival-kunstner med overrides
  (`bandMapIdentities`) og månedlig validering; sidst kendte gode data ved API-fejl; status pr. kunstner. Ny
  relationsmodel: rå score begge veje, direkte styrke √-normaliseret for popularitet, fælles naboer og tillid hver for
  sig; direkte/afledt adskilt i UI og AI-prompt; ingen procenter. Hierarkisk genre-taksonomi med vægtet medlemskab og
  tilpasset granularitet (Copenhell: metal-undergenrer, Roskilde: familier). Stabilt, isotropt layout; etiketter uden
  overlap; knapper til drej/zoom/nulstil; visningerne Genrekort, Kunstner og Min opdagelse; genrefiltre, søgning og
  dækning. Regressionsdata og målinger (før/efter i plan.md). SW v78.
- 022: kuben er organiseret efter genre – samme genrefamilie bor i samme kvarter (farve), og navne uden lyttedata
  placeres efter deres genre. Genrer fra Wikidata og MusicBrainz. SW v77.
- Roskilde: samme kompakte look som Copenhell (`plainType`) og band-netværk (`bandMap`, ListenBrainz). ♥ vises ved
  navnet på kortet, når menuen er slået til. SW v76.
- Copenhell: tydeligere ikon for band-netværket i menuen (egen kube-tegning i tekstfarven i stedet for 🕸). SW v75.
- Copenhell: menuen bag »⋯« glider op under navnet i stedet for at lægge sig over det. SW v74.
- 022: boblerne i band-netværket er så store, som navnet er hørt (antal lyttere på ListenBrainz – arealet følger
  antallet). SW v73.
- Copenhell (`plainType`): knapperne på hvert navn (+, ♥, Spotify, band-netværk) ligger i en lille menu bag »⋯« – smallere
  kort. Band-netværket åbner på det valgte navn. SW v72.
- 022: Band-netværk i 3D (Copenhell): festivalens navne i en kube, der kan drejes og zoomes – tæt på hinanden, når
  de samme folk lytter til dem (ListenBrainz). Tryk på et band for at se, hvem fans også hører. AI-anbefaleren får de
  samme lyttedata med. `scripts/related.mjs` henter data, ugentligt. SW v71.
- Copenhell (`plainType`): navne skrevet med kun store bogstaver vises i almindelig skrift (»BAD BREEDING« → »Bad
  Breeding«); korte forkortelser som D-A-D og AC/DC beholdes.
- Knappen »Vis hele programmet« hedder nu »Vis program«. SW v69.
- Copenhell (`plainType`): kompakt hoved – kildelinjen under vejret er flyttet til vejr-chippens tooltip, mindre luft.
  SW v68.
- Copenhell (`plainType`): sted og datoer under navnet er fjernet – de står på forsiden. SW v67.
- Copenhell (`plainType`): plan-linjen kan foldes ud – én linje med antal, og »Vis min plan«, »Del plan« og »Importér«
  når den åbnes. SW v66.
- Copenhell (`plainType`): endnu mere minimalistisk – ingen dødningehoveder, mindre festivalnavn, flade kort. SW v65.
- Copenhell: almindelig skrift med små og store bogstaver i programmet (`plainType`) – bedre læsbarhed og mere plads;
  kun festivalnavnet i display-skrift. Forsøg, først på Copenhell. SW v64.
- 021 (rettelse): »Vis min plan« / »Vis hele programmet« følger nu samme dag – eller »Alle« – i begge visninger, og
  dagen placeres igen korrekt, når en visning vises. SW v63.
- 021 (rettelse): listen kunne blive skåret af (fx »Senere« på Tinderbox). Sporet får ikke længere en fast højde; i
  stedet trimmes de andre dage til højden af den dag, man står på – den kan aldrig skæres. SW v62.
- 021 (rettelse): dag-fanen fulgte ikke med ved swipe, når siden åbnede på første dag (den ventede på en scroll, der
  aldrig kom). SW v61.
- 021: dage som sider (swipe) er slået til for alle festivaler. SW v60.
- 021: fanen »Alle« viser hele programmet under hinanden (fx til AI-anbefalingerne); valget huskes på telefonen. SW v59.
- 021 (rettelse): swipe mellem dage stoppede halvvejs på iPad – nu ændres intet, mens man swiper; når scrollen er
  faldet til ro, lægges den præcist på nærmeste dag, og så opdateres faner og højde. SW v58.
- 021 – Dage som sider (forsøg, Copenhell): swipe mellem dagene, dag-faner der hænger under plan-bjælken, åbner på i
  dag; også i »Vis min plan«. Slås til med `dayPager: true` i config. SW v57.
- Roskilde: mørkere base (#d95500 i stedet for #ff7300) og endnu mørkere plasma (#b84600, #9e3a00, #c44f00,
  #7a2c00); kort #b84a00. Hvid tekst nu 4,0:1 mod 2,7:1 før. SW v56.
- Yatzy: stadig spor af terninger på iPad. Nu flyttes terningerne ikke mellem brættet og bakken – hver har sin faste
  plads (tom, mens den holdes), bakken viser kopier, og brættet tegnes helt om efter hver ændring. SW v55.
- Terningespil: på iPad blev der hængende spor af terninger, når de blev flyttet til bakken (Safari). Bægerets skygge
  er flyttet ind i tegningen (ikke et CSS-filter på et bevægeligt element), og terningerne har deres eget lag. SW v54.
- Raflebægeret: bund, munding og sømme buer nu som rigtige ellipser (før knækkede bunden ved hjørnerne, og den øverste
  søm buede den forkerte vej). SW v53.
- Raflebægeret (Mejer, Yatzy, Snyd) er tegnet om: mørkt blankt læder, flettede sømme foroven og ved mundingen og et
  præget nordisk knudebånd – egen SVG, ingen billedfiler. Mejer: terningerne kan ikke længere skimtes ved bægerets
  kant. SW v52.
- 018 – Snyd (`snyd/`, ikon på forsiden): løgnerterninger for 2–6 spillere på én telefon. 4 terninger hver, enere er
  jokere, taberen mister én. Hver ryster og kigger i skjul i sit eget bæger; ved »Snyd!« løftes alle bægre, appen
  tæller og siger, hvem der mister en terning. SW v51.
- 017 (rettelse): Yatzy – terninger kan flyttes til/fra bakken også efter sidste kast; knappen siger »Ingen kast
  tilbage«. SW v50.
- 017 – Yatzy (`yatzy/`, ikon på forsiden): 1–6 spillere med initialer, fælles pointkort med skandinaviske rækker,
  bonus og total. Samme raflebæger og lyd som Mejer (nu delt i `dice-cup.js`); hold terninger i en bakke, 3 kast,
  tryk i din kolonne for at skrive, fortryd, spillet gemmes på telefonen. SW v49.
- 016 (rettelse): Mejer ryster kun med knappen »Ryst« – telefonens bevægelse bruges ikke længere (rystede, når
  telefonen blev givet videre). SW v48.
- 016 (rettelse): Mejer – kig løfter bægeret helt fri af terningerne (hold hvor som helst på brættet), og buddet siges
  højt: ingen meld-liste, kun Ryst, Kig og Løft. Spilikon lige under festivalerne på forsiden. Ryst skal være et rigtigt ryst (4 kraftige ryk inden for 0,8 s) – ikke når telefonen gives videre. SW v47.
- 016 – Mejer: raflebæger på grønt bræt (`mejer/`, link fra forsiden under »Spil«). Terningerne skifter kun ved ryst –
  ryst telefonen eller tryk »Ryst« – med lyd af terninger i læder og et dunk, når bægeret sættes (Web Audio, ingen
  lydfiler, kan slås fra). Hold på bægeret for at kigge i skjul; meld, send videre, løft eller tro på det. SW v46.
- 015 – Vejret de næste timer: lille vejrfelt under festivalens navn (ikon, temperatur, sted og »Tørt de næste 6 t« /
  »Regn fra kl. 17« / »Regn nu«), som linker til DMI's lokale udsigt. DMI's egen prognose (HARMONIE) via Open-Meteo,
  hentet fra telefonen med kun festivalens koordinater; gemt 30 min, offline det sidste svar (under 6 t). Sted pr.
  festival i config (`weather`, koordinater og GeoNames-id fra Wikidata). SW v45.
- 014 – Nu på scenerne: lige under nedtællingen til din næste koncert viser en tavle hver scene med hvem der spiller nu
  (til kl.) og hvem der er næste inden for 3 timer (kl., »om 30 min«); koncerter i din plan er markeret. Kun når der
  sker noget, i begge visninger, natten med som dagen før, offline. Ny test fanger syntaksfejl i app-filerne. SW v44.
- Copenhell: dødningehovedernes øjne blinker nu samtidigt, langsomt (6 s) og i mørkere rød. SW v43.
- Copenhell: dødningehoved på begge sider af titlen (ejerens foto, fritlagt) med røde lys i øjnene, der skifter og flakker (SVG;
  stille ved »reducér bevægelse«). Ny valgfri config-nøgle `emblem` (billede i app/icons/), i
  versalernes højde. Pilen ↗ ved festivalnavnet er fjernet (navnet er stadig et link til programmet). SW v42.
- Plasma: hele laget drejer og driver nu langsomt (transform, 70 s) oven i pletternes egen bevægelse – kunne ikke ses på
  iPad, hvor Safari ikke gentegnede den flyttede baggrund. Laget er et kvadrat større end skærmens diagonal, så hjørnerne
  aldrig ses. Roskildes pletter er lidt mørkere, så bevægelsen kan ses. SW v41.
- Roskilde: i stedet for farvespillet fra orange til lilla glider bløde pletter i mørkere orange (#e86000–#a63e00)
  langsomt rundt på grundfarven #ff7300. Ny valgfri `plasmaSoft` (slørede pletter uden kant). Plasmaen bevæger sig
  langsommere og ad flere veje (90 s), også på Heartland. SW v40.
- Heartland i egne farver fra heartlandfestival.dk: sort/hvid med Heartlands grønne #2cea8b, sorte kort med hvid
  skrift og grå plasma, der flyder langsomt rundt i baggrunden. Ny valgfri temanøgle `plasma` (2–4 farver, bløde
  former på bg; står stille ved »reducér bevægelse«; teksten testes mod hver farve). Rettet: »AI-indstillinger« brugte
  sidens tekstfarve på kortfarven (usynlig på sorte kort). SW v39.
- Rettet: på iPad/iPhone (Safari) stoppede farvespillet halvvejs nede, når man scrollede – baggrundslaget får nu sit
  eget lag i den store viewport-højde og ligger bag siden uden negativt z-index. SW v38.
- 013 – Vis min plan: knappen »Vis min plan« (`#min-plan`) viser kun din plan dag for dag med start–slut og
  overlap-advarsler, og øverst en nedtællingsbar: hvem der spiller nu (og hvornår de slutter), og hvem der er næste –
  scene, tid og »om 1 t 55 min«. Natten hører til dagen før (fx 04:00 fredag = natten til lørdag), tiderne er
  festivalens lokale tid (`site.json` `timeZone`), også på en telefon i en anden tidszone. Uden spilletider siger
  baren det ærligt og tæller ned til festivalen. Virker offline; intet sendes. SW v37.
- Smukfest: farvespil fra mørk til lysere grøn med guldskær (sol gennem bøgeskoven); dæmpet tekst lidt lysere
  (#dde6df), så den kan læses på den lyse grønne. SW v36.
- Copenhell: ejerens kuraterede genreknapper fra den gamle Copenhell-app (12 metal- og rockgenrer, fx Heavy Metal
  (Trad), Dødsmetal, Doom, Glam, Gothic og Speed Metal) via `genres` i config – før var det de 14 mest brugte genrer
  i programmet.
- Copenhell: farvespil fra sort til midnatsblå med køligt blåt glansskær. Glansens farver kan nu vælges pr. festival
  (`skyGlow` øverst, `skyDepth` i bunden); Roskilde beholder det varme gule skær. SW v35.
- Roskilde: farvespil som i app-ikonet – baggrunden glider fra orange over rød til lilla (`theme.sky`, 2–4 farver;
  teksten testes mod hver farve) med glans: varmt lysskær øverst, lilla glød i bunden, blødt mørkt hjørne og et
  skær på kortene. Plan-bjælken er halvgennemsigtig, så farverne skinner igennem. SW v34.
- Roskilde i festivalens egne farver fra roskilde-festival.dk: orange #ff7300, kort i bundfarven #d66501, hvid skrift
  og hvid »Del plan« med orange skrift. Ejerens valg, under WCAG AA (2,7:1) – constitution 1.4.0 (VI) giver en
  dokumenteret undtagelse (`contrastException`, mindst 2,5:1). Nye valgfrie temafarver `onSurface`/`mutedOnSurface`.
- 011 v5 – Rygtebørsen: stilen skal passe. Den daglige kørsel henter genrer (Wikidata, ellers MusicBrainz) til navne
  uden; kendt stil kræver fælles stilfamilie, metal kun hvor metal er stærk, og europæiske navne kun med vist match.
- Forsiden viser festivalernes korte navn ("Roskilde", "Heartland") uden "Festival"; det fulde navn bruges stadig
  på festivalsiden og til skærmlæsere.
- 012 – Heartland Festival (Egeskov, 10.–12. juni 2027) er med som nr. 4 efter Smukfest. Datoer fra festivalens egen
  side; program fra festivalens officielle Spotify-playliste og RoskildeProgram (når filen udkommer); farver er en
  pladsholder. Constitution 1.3.0 (scope).
- 011 v4 – Rygtebørsen kender andre europæiske festivaler: store navne fra MusicBrainz' festivalprogrammer (Hellfest,
  Graspop, Rock am Ring, Hurricane, Pinkpop, Sweden Rock …) inden for 1500 km, der spiller tæt på – med by, dato og
  link. »Hul i turnéen« vises. Ugentligt (`scripts/eu-festivals.mjs`). Ticketmaster udgår. v30.
- Rygter i medierne: kun overskrifter, der spekulerer (rygte, gæt, ønskeliste, kan erstatte, leak …) – almindelige
  festivalnyheder vises ikke længere som rygter.
- 011 v3 – Rygter i medierne: overskrifter fra Festileaks', Soundvenues og GAFFA's officielle RSS-feeds, der nævner
  festivalen, vises i Rygtebørsen med kilde, dato og link (kun titlen – aldrig brødtekst). Et stort navn i en
  overskrift får »Nævnt af <kilde>« og rykker op. Hentes dagligt (`scripts/rumour-feeds.mjs`). Constitution 1.2.0
  (II og VII: citerede rygter og RSS-overskrifter). v29.
- 011 v3 – »Følg rygterne« i Rygtebørsen: søgelinks til Festileaks, eFestivals-forum og Reddit med festivalens navn og
  år, Clashfinder, og festivalens egne kilder (Roskilde: r/roskildefestival). Kun links. v28.
- 011 – Rygtebørsen (version 1): foldet sektion på festivalsiden med navne fra de andre festivaler i appen, der
  spiller tæt på i tid og passer i stilen – med festival og dag som dokumentation, mærket »ikke bekræftet«. Kun
  appens egne programmer; aldrig i plan, nyheder eller søgning. Kun store navne (Wikipedia på mindst 20 sprog,
  hentet dagligt fra Wikidata af `scripts/reach.mjs`) – små lokale navne er ikke rygter. v27.
- 005 rev. 2 – plan som fil: »Importér« ved siden af »Del plan« læser en vens plan-fil (eller en tekst med et
  plan-link); »Del som fil« i del-panelet sender planen som JSON via delingsarket eller gemmer den. v26.
- Festivalsiden skrev »null« nederst, når appen var installeret på hjemmeskærmen (genvejskortet vises ikke dér). v25.
- Ejerens rækkefølge på forsiden, i festivalvalget og i nyhederne: Copenhell, Roskilde, Smukfest, Tinderbox, NorthSide,
  Distortion (`order` i config; dato bruges kun ved lige). Den nyeste uges nyheder vises som én liste i den
  rækkefølge, uanset hvilken dag udgaverne kom. v24.
- 010 – Program fra RoskildeProgram for Roskilde, NorthSide og Tinderbox: festivalernes officielle playlister er
  guldstandard for hvem; programfilerne (ny generisk adapter `json`, `lineup.program`) giver dage, scener, tider og
  officielle beskrivelser. Navne kun i programfilen vises med »?«. Kører dagligt (`program-daily.yml`); festivalsiden
  viser »Program tjekket <dato>«. Roskildes tomme håndliste er slettet. v23.
- Roskilde: varm palet i stedet for sort – tekst mørkebrun (#2b1306), accent rustrød (#7a1c0a) til knapper og ♥,
  og plan-ramme/plan-knap i rustrød via det nye valgfri tema-felt `mark` (mangler det, bruges `text` som før – de
  andre festivaler er uændrede). Kontrast-testen dækker nu også plan-knap og plan-ramme. v22.
- Del-panelet: de to forklaringer er samlet i én kort linje. v21.
- Roskilde: kunstnerkortene er lys fersken (#f7bd94) i stedet for næsten hvid – mindre hårdt mod den orange baggrund. Kun `surface` i config.
- »Skjul QR-kode« virker: `hidden` vinder nu altid over CSS'ens `display` (QR-boksen blev stående). v20.
- Forsidens nyheder: navnene står i forsidens lyse skrift – Roskildes mørke tekst forsvandt på den mørkeblå baggrund
  (festivalfarven bliver i overskriften). Alle udgaver fra den nyeste uge vises åbne, så festivaler med navne fra
  en dag før (fx Copenhell og Smukfest) ikke gemmer sig under »Tidligere uger«. v19.
- QR-kode til delte planer (005 FR-006): »Vis QR-kode« i del-panelet viser planens link som QR-kode med dine
  initialer stort ved siden af – venner scanner den med kameraet. Koden tegnes lokalt i `js/qr.js` (ingen ekstern
  tjeneste), følger planen, mens den er åben, og er testet bit for bit mod en uafhængig encoder. v18.
- 005 revision 1 – delte planer: »Del plan« er altid synlig igen. Skriv dine initialer og del planen som link
  (delingsark eller kopiér) eller skriv den på et NFC-tag (Chrome på Android; alle telefoner kan læse tagget).
  Den, der åbner linket, ser din plan som farvede initialer (fx grøn »JL«) i kunstnerboksene; flere venner får hver
  sin farve og kan fjernes. Ingen server – planen ligger i linket. v17.
- Groq-nøglefeltet er ikke længere et adgangskodefelt (vises stadig som prikker): Chrome tilbød gemte adgangskoder,
  når man trykkede i søgefeltet på forsiden. v16.
- Fane-ikoner fra de gamle apps: Roskildes orange ikon og Copenhells 💀 (`favicon` i config, filer i app/icons/).
- AI-anbefaler: Roskilde får den gamle apps 13 genrer (Pop, Rock, R&B, Indie Rock, Hip-hop/Rap, Elektronisk, Punk,
  Heavy, Singer-songwriter, Folk/Traditional, Latin, Global/Afro, Eksperimentel) via `genres` i config – før var der
  kun genrer for 5 af 49 navne. Andre festivaler kan få deres egen liste samme vej.
- Festivalsiden er slanket (ejerens ønske): festivalnavnet i toppen er link til det officielle program; årstal,
  nedtælling, datobekræftelse, Følg-knap, nyhedslink og »Se det officielle program« er fjernet. Festivaler følges
  på forsiden. v14.
- Forsiden: »Nye navne«-plakaten er fjernet – for meget fyld (ejerens ønske). Nyhederne står i »Ugens nye navne«. v13.
- Workflow *Deploy AI-Worker*: deployer den fælles Groq-nøgles Worker via Cloudflare API-token (GitHub-secrets),
  lægger nøglen som Worker-secret og skriver adressen i site.json. Vejledning i worker/README.md.
- Opdateringer slår igennem med det samme: service workeren henter den nye version uden om browserens HTTP-cache,
  rydder gamle kopier og genindlæser siden én gang, når den nye version tager over (ejeren så gammel tekst). v12.
- Programmet: kun +-knappen lægger et navn i planen – et tryk på kortet eller navnet gør ikke længere (ejerens ønske).
  Navnet åbner kunstnersiden. Service worker v11.
- Kontrol-playliste (`lineup.check`): navne på en Spotify-playliste, som kilden mangler, vises som advarsel i den
  ugentlige kørsel – tilføjes aldrig. Copenhell kontrolleres mod Lars' »Copenhell 2027«. Håndholdt liste
  (`lineup.file`) virker nu for alle kilder; Saltatio Mortis og PeelingFlesh lagt ind for Copenhell (ejerens ønske).
- Ny lineup-adapter `spotify` (spec 002, FR-007–010): festivalens officielle playliste via Spotifys Web API, kun fra
  festivalens egen konto, flettet med den manuelle liste. Kræver secrets `SPOTIFY_CLIENT_ID`/`SPOTIFY_CLIENT_SECRET`.
- 006 revision 2: Groq-nøglen kan sættes én gang på forsiden og gælder alle festivaler. Klar til fælles nøgle: en
  Cloudflare Worker (`worker/`) med nøglen i secrets, origin-tjek, rate limit og cache – når den er deployet og
  `ai.endpoint` står i site.json, virker anbefalingerne uden egen nøgle. Service worker v10.
- AI-anbefaler: eksemplerne i »Egne favoritkunstnere« passer til festivalen (`favoriteExamples` i config, fx metal for
  Copenhell) – ejerens ønske; uden eksempler en neutral tekst.
- 006 revision 1: AI-anbefalinger på festivalsiderne som i den gamle app – ♡ på navne, man kan lide, favoritgenrer fra
  festivalens egen lineup, op til tre egne favoritkunstnere og egen Groq-nøgle (kun i browseren). Rangeret liste med
  dag/scene og begrundelse; forslagene lyser op i programmet (top 10 i guld). Kun kunstnere fra lineup.
- Ugentlig kørsel kan ikke længere trække ud: AI-teksten stopper, når Groq ikke har svaret for to navne i træk, og
  efter højst 12 minutter (`--minutes`); trinnet har desuden et loft på 20 minutter. Navne uden tekst prøves igen
  næste uge. Commit-trinnet henter main før push, så en merge under kørslen ikke giver afvist push.
- Festivalsiderne efter ejerens gamle festival-app: centreret logo i display-skrift, spærret undertekst, årstals-badge
  med kant, korn og et tæt program (3 px mellemrum, navne i smal skrift, dage med prik). Tider og accenttekst i
  festivalens egen farve, kun når den kan læses (`app/js/colors.js`, testet for alle festivaler); »Følg« i toppen.
- Forsiden: kompakt og enkel top (ejerens ønske) – kun app-ikonet som sticker og »Festival/sommer« tæt sat;
  rastersol og stempel fjernet; tættere festivallinjer.
- Forside og arkiv som serigraferet gig-plakat (ejerens ønske: »mere kant, mere artistic«): flade trykfarver på
  natteblåt papir, ikonets sol som tofarvet raster i forskudt tryk, stempel »Uofficiel«, display-skrift (Anton, OFL,
  ligger selv i `app/fonts/`) og mono til småtekst. Festivalerne står som linjer på plakaten (dato, navn, by,
  nedtælling; festivalens egen farve fylder linjen ved tryk). Ugens nye navne sat som line-up-plakat – størrelsen følger
  navnets længde og står som typografi, ikke rangorden.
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
