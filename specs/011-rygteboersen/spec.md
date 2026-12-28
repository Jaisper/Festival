# Feature 011 – Rygtebørsen (version 1)

> **Fjernet 28/12 2026** efter ejerens ønske (»det meste synes usandsynligt«): sektionen, de daglige jobs
> (mediernes RSS-feeds og andre europæiske festivaler), data og tests er taget ud. Opslaget af navnenes kendthed og
> genrer (`scripts/reach.mjs`) bliver, fordi resten af appen bruger genrerne.

## Baggrund
Ejerens idé: kunstnere på turné spiller ofte flere festivaler tæt på hinanden. Kan appen pege på navne, der kunne
dukke op på en festival, fordi de alligevel er i nærheden – og passer i stilen?

## Afgrænsning (version 1)
Rygterne beregnes **kun** fra data, appen allerede har: de seks festivalers egne, officielle programmer og datoer.
Ingen nye kilder, nøgler eller scraping. Turnédata (fx Bandsintown) vurderes først i en senere version, når
vilkårene er tjekket. Rygtegrupper på Reddit/Facebook bruges ikke, og AI må aldrig finde på rygter.

## Brugerhistorie
Som festivalgænger vil jeg på festivalsiden kunne folde »Rygtebørsen« ud og se navne fra de andre festivaler, der
spiller tæt på i tid – med begrundelsen ved hvert navn – så jeg kan gætte med, uden at tro det er annonceret.

## Krav
- FR-001: Et rygte er et navn, der spiller (ikke aflyst, ikke »?«) på en anden festival i appen i samme år, inden
  for 45 dage fra festivalens udgave, og som ikke allerede står på festivalens program.
- FR-002: Hvert rygte viser sin dokumentation: hvilke festivaler og hvilke dage (link til kunstnerkortet), og hvilken
  stil der passer, hvis det kan ses af genrerne.
- FR-003: Stilmatch beregnes ud fra festivalens egne genrer (brede familier: metal, rock, pop/R&B …). En festival med
  én dominerende stil (≥ 60 %) får kun navne i den stil. Metalnavne foreslås kun, hvor metal er en stærk stil.
- FR-004: Uden vist stilmatch kræves mindst to andre festivaler. Styrke 1–3 (prikker) efter nærhed i tid, antal
  festivaler og stilmatch.
- FR-005: Sektionen er foldet sammen og mærket »ikke bekræftet«; de andre programmer hentes først, når den åbnes.
- FR-006: Rygter kommer aldrig i Min plan, nyhederne eller søgningen.
- FR-007: Vises kun for den aktuelle udgave (ikke når siden viser sidste års program), og højst 12 navne.

## Succeskriterier
- Copenhell får ingen popnavne; Roskilde får danske navne, der spiller to andre steder i samme periode.
- Ingen påstande uden kilde i appens egne data.

## Revision 1 – kun store navne
Ejeren: »Det kan også være store bands på tour i Europa. Små lokale navne nok ikke så interessante.«
- FR-008: Kun store navne bliver til rygter: kunstneren har en artikel på mindst 20 sprogudgaver af Wikipedia
  (Wikidata). Navne med færre – eller uden entydigt match på Wikidata – er ikke rygter. Antallet vises ved rygtet.
- FR-009: Tallet hentes uden nøgle i den daglige kørsel (`scripts/reach.mjs`) og i den ugentlige AI-tekst; navne uden
  match prøves igen efter 30 dage.
- FR-010: Da navnene nu er store, er én festival i nærheden nok (krav om to festivaler uden stilmatch udgår). Styrken
  stiger for navne med mindst 50 sprog.
- Senere (version 2): rigtige turnédatoer i Europa for de store navne – kræver en kilde, hvis vilkår tillader det.

## Version 2 – turnédatoer i Europa (Ticketmaster Discovery API)
Ejeren: »Søg bredt på kilder til tours og koncerter i Europa. Husk kun større navne der kan overraske på festivalerne.«

### Kildevalg (december 2026)
| Kilde | Adgang | Valg |
|---|---|---|
| Ticketmaster Discovery API | Gratis nøgle; 5000 kald/døgn; søgning på kunstner, land og dato; dækker bl.a. DK, SE, NO, FI, DE, NL, GB, BE, PL | **Valgt** |
| MusicBrainz events | Fri (CC0), 1 kald/s – men kommende koncerter er tyndt registreret | Måske supplement senere |
| Bandsintown | Kræver skriftlig aftale og app-id; data må ikke gives videre | Fravalgt |
| JamBase | 1000 kald/md., ikke-kommerciel, dækning af Europa usikker | Fravalgt |
| Songkick | Lukket for hobbyprojekter | Fravalgt |
| setlist.fm | Kun afholdte koncerter | Fravalgt |
| Eventim, Resident Advisor, Live Nation-sider | Intet offentligt API; skrabning strider mod constitution VII | Fravalgt |
| Reddit/Facebook-rygtegrupper, AI | Ikke en kilde til fakta (constitution II) | Aldrig |

### Ticketmasters vilkår (General Terms of Use, opdateret 27/6 2023) – og hvordan vi overholder dem
- Licensen er gratis, verdensomspændende og ikke-eksklusiv; den må ikke sælges, og der må ikke tjenes penge på den →
  appen er gratis og uden reklamer.
- »Cache or store any Event Content other than for reasonable periods in order to provide the service« → vi gemmer kun
  kommende koncerter for den aktuelle sæson, hentes på ny hver uge, og afholdte koncerter fjernes.
- »Remove … within 24 hours any Event Content … that the owner asks you to remove« → en enkelt fil kan rettes og
  udgives med det samme; fremgangsmåden står i `plan.md`.
- Privatlivserklæring i appen om, hvordan data fra besøgende indsamles → appen indsamler intet; en kort note i
  sidefoden siger det, og at turnédatoerne kommer fra Ticketmaster.
- Mange kald, der ikke kommer af brugerhandlinger, kan blive begrænset → én ugentlig kørsel med få hundrede kald, og
  de besøgendes browsere kalder aldrig Ticketmaster.
- Hver koncert linker til Ticketmasters egen side for koncerten.

### Krav
- FR-011: En ugentlig kørsel i Actions (`TICKETMASTER_API_KEY` som GitHub-secret; mangler den, springes trinnet over)
  henter musikbegivenheder i Nordeuropa (DK, SE, NO, FI, DE, NL, BE, GB, PL) fra 14 dage før til 14 dage efter hver
  festivals udgave.
- FR-012: Kun store navne: mindst 20 Wikipedia-sprog (samme mål som revision 1, slået op i Wikidata og gemt). Navne,
  der allerede står på festivalens program, springes over; festivaler som begivenheder tæller ikke som turnédatoer.
- FR-013: »Hul i turnéen« giver det stærkeste rygte: koncerter både før og efter festivalen (højst 5 dage væk) og ingen
  koncert i festivaldagene. Én koncert i nærheden (højst 3 dage) er et middel rygte; højst 14 dage et svagt.
- FR-014: Stilmatch som i version 1: en festival med én dominerende stil får kun navne i den stil.
- FR-015: Hvert rygte viser dokumentationen – by, land og dato for koncerterne, med link – og »Kilde: Ticketmaster«.
  Rygter fra version 1 (de andre festivaler i appen) og version 2 vises i samme liste, sorteret efter styrke.
- FR-016: Data i `app/data/rumours/<år>.json` med `checked`, kilde og kun kommende koncerter.

## Version 3 – åbne rygtekilder
Ejeren: »Vi kan godt gå mere åbent til det« – med en liste over rygtekilder (Reddit, Soundvenue, GAFFA, Undertoner,
Clashfinder, eFestivals, Festileaks, »Festivalisten«).

### Tjek af kilderne fra GitHubs servere (probe.yml, 20/12 2026)
| Kilde | Svar | Brug |
|---|---|---|
| Festileaks `/feed/` og `?s=` | RSS 200; søgning 200; robots tillader | Søgelink nu; feed i punkt 2 |
| Soundvenue `/feed` | RSS 200 (`?s=` gav forsiden) | Feed i punkt 2 |
| GAFFA `/rss` | RSS 200 (1,1 MB); søgeadresser 404 | Feed i punkt 2 |
| Undertoner | svarer ikke | – |
| Clashfinder | 200; robots `Crawl-delay: 10` | Link til listen |
| Reddit | 403, robots `Disallow: /`; RSS lukket 13/11 2026, API lukker 3/2027 | Kun links |
| eFestivals-forum | Cloudflare-udfordring | Kun søgelink |
| »Festivalisten« | findes ikke (ingen spor) | – |

### Krav
- FR-017 (punkt 1, bygget): »Følg rygterne« i Rygtebørsen – søgelinks med festivalens navn og år (`site.json` →
  `rumours.search`, `{q}`), faste links (`rumours.links`) og festivalens egne (`rumourLinks` i config, fx
  r/roskildefestival). Intet hentes eller citeres; mærket »andres gæt, ikke bekræftet«.
- FR-018 (punkt 2, næste): overskrifter fra officielle feeds (Festileaks, Soundvenue, GAFFA), der nævner festivalen –
  én gang om ugen i Actions, vist med kilde, dato og link og mærket »Rygte – ikke bekræftet«. Kræver tilføjelse til
  constitution II: citerede rygter med kilde og link er tilladt; appen formulerer aldrig selv et rygte.
- FR-019 (punkt 3, næste): et stort navn (≥ 20 Wikipedia-sprog) i en sådan overskrift får »Nævnt af <kilde>« i
  Rygtebørsen.

## Version 4 – andre europæiske festivaler (MusicBrainz)
Ticketmaster kræver en virksomhedskonto (ejeren kunne ikke oprette sig som privat) → udgår. MusicBrainz' åbne data
(CC0, uden nøgle) har 2027-programmer for mange europæiske festivaler (målt 20/12: Hellfest, Graspop, Rock am Ring/
im Park, Hurricane, Southside, Pinkpop, Tons of Rock, Sweden Rock, BST Hyde Park, Primavera m.fl.), men næsten ingen
almindelige koncerter. Stærkest for metal og rock.
- FR-020: Én gang om ugen hentes festivalbegivenheder fra 14 dage før vores første til 14 dage efter vores sidste
  festival, inden for 1500 km fra Danmark (`site.json` → `rumours.europe`). Vores egne festivaler springes over.
- FR-021: Optrædende hentes fra dag- og scenebegivenhederne og samles under festivalens navn. Kun store navne
  (≥ 20 Wikipedia-sprog fra Wikidata – samme mål som revision 1); genrer fra Wikidata bruges til stilmatch.
- FR-022: Et navn, der spiller en europæisk festival tæt på (samme point for nærhed som version 1), bliver et rygte
  med festival, by, dato og link til MusicBrainz. »Hul i turnéen« (koncert ≤ 5 dage før og efter, ingen under) giver
  +2 og vises.
- FR-023: MusicBrainz højst ét kald i sekundet, navngiven user-agent, venter ved 503/429; Wikidata i samlede SPARQL-
  kald (150 navne pr. kald). Caches i `cache/musicbrainz.json` (steder for altid, optrædende 7 dage, rækkevidde 30).

## Version 5 – stilen skal passe
Ejeren: »Ret rygterne så de passer til stilen.« Første rigtige kørsel af version 4 (21/12) gav metal overalt:
Distortion fik Arch Enemy og Amon Amarth, Heartland og NorthSide mest metal og punk. To årsager: MusicBrainz' data er
tungest på metalfestivaler, og stilen blev kun tjekket på smalle festivaler. Samtidig havde de fleste programmer
næsten ingen genrer (Heartland 0 af 15, Roskilde 5 af 50), så stilen kunne ikke måles.
- FR-024: Den daglige kørsel (`scripts/reach.mjs`) henter også genrer til navne uden: Wikidata (P136), ellers
  MusicBrainz – samme kilder som AI-teksten. Intet fundet → `genresChecked`, nyt forsøg efter 30 dage.
- FR-025: En festivals stil er kendt, når mindst 8 af dens navne har genrer (stærke familier ≥ 15 %, som i FR-003).
  Når stilen er kendt, skal et navn med kendt stil dele en stærk familie – ellers er det ikke et rygte (erstatter
  minuspointet fra version 1).
- FR-026: Metalnavne er kun rygter, hvor metal er en stærk familie – også når festivalens stil er ukendt (T105).
- FR-027: Et navn, der kun spiller andre europæiske festivaler, kræver et vist stilmatch; er festivalens stil ukendt,
  bruges de europæiske data ikke.
- FR-028: Et citat i medierne (»Nævnt af«) går forud for stilreglerne, som før.
