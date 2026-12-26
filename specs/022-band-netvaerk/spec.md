# 022 – Band-netværk (3D)

Ejeren 2026-12-25: »Crazy idea... netværksdiagram over hvor tæt de forskellige bands er relaterede.. F.eks hører man x
hører man y og z (mere end f og g..). Kunne tænke mig en 3d Cube der kan drejes og zoomes ind og ud.« Senere: »Ja, giv
adgang til ListenBrainz og kør på« og »Listenbrainz kan også anvendes sammen med ai anbefaler«.

## Krav
- **FR-001** Datagrundlag er lyttedata, ikke gæt: ListenBrainz »lignende kunstnere« (åbne data fra rigtige
  lyttesessioner, uden nøgle), slået op via kunstnerens MusicBrainz-id. Hentes af pipelinen til
  `app/data/<id>/<år>/related.json` med kilde og dato. Appen henter intet udefra.
- **FR-002** MusicBrainz-id findes ved præcist navne-match (eller alias). Deler flere kunstnere navnet, vælges den,
  hvis MusicBrainz-tags passer til festivalens egne genrer – ellers ingen (constitution II).
- **FR-003** To navne forbindes, når det ene er blandt det andets lignende kunstnere (direkte), eller når deres lister
  overlapper (fælles naboer, cosinus). Vægt 0–1; svage forbindelser (< 0,08) udelades.
- **FR-004** Siden `netvaerk/?f=<id>`: navnene i en kube, der kan drejes (én finger/mus) og zoomes (to fingre/hjul).
  Tæt forbundne ligger tæt. Tryk på et band → det og dets naboer fremhæves, og en liste viser »Lytter man til X, lytter
  man også til …« med styrke. Bands i ens plan og med ♥ er markeret. Navne uden data står i en liste for sig.
- **FR-005** Det samme valg findes som en almindelig liste (select + knapper) for tastatur og skærmlæser.
- **FR-006** AI-anbefaleren får lyttedata for de ♥-markerede navne med (både egen nøgle og den fælles Worker).
- **FR-008** Opdateres ugentligt i den ugentlige kørsel (`news.yml`): nye navne slås op, og lyttedata for kendte navne
  hentes igen efter 30 dage (ejeren: »Husk at opdatere med nye navne – check op ugentligt«).
- **FR-009** Boblens størrelse viser, hvor hørt navnet er: antal lyttere på ListenBrainz (popularity-API'et), arealet
  proportionalt med antallet i forhold til festivalens mest hørte (ejeren: »Str på de enkelte bobler afh af hvor stort
  navnet er relativt til andre ift f.eks antal lyttere«).
- **FR-010** Kuben organiseres efter genre: hver genrefamilie (Metal, Punk/hardcore, Rock, Pop/R&B, Hip-hop,
  Elektronisk, Folk/country, Jazz, Andet) har sit kvarter og sin farve; navne med beslægtede genrer trækkes sammen, og
  navne uden lyttedata placeres efter genren alene. Ukendt genre → intet kvarter. Genrer: programmets (Wikidata) +
  MusicBrainz (ejeren: »Cubes skal organiseres så kunstnere indenfor samme genre bor tæt på hinanden«).
- **FR-007** Slås til pr. festival med `bandMap: true`; først Copenhell, så Roskilde (2026-12-25).

## v2 – arkitektur og algoritmer (2026-12-25)
Ejeren bad om en kritisk forbedring af datakvalitet, relationsmodel, genre-intelligens, layout og opdagelse – med
kuben, den statiske PWA, ListenBrainz og nul afhængigheder bevaret. Krav herunder erstatter FR-002, FR-003 og FR-010,
hvor de er i strid.

### Undersøgelse: hvad betyder ListenBrainz' score?
Algoritmen `session_based_days_7500_session_300_contribution_5_threshold_10_limit_100…` tæller, i hvor mange
lyttesessioner (300 s vindue, højst 5 bidrag pr. bruger, 7500 dage) to kunstnere optræder sammen. Målt på vores egne
data (cache, 2026-12-25):
- Scoren er **symmetrisk**: i alle 52 par, hvor begge lister indeholder hinanden, er scoren ens begge veje.
  Tilsyneladende asymmetri skyldes kun, at listerne er skåret ved 100 navne eller score 10.
- Scoren er **popularitetsfarvet**: log(topscore) og log(lyttere) korrelerer 0,93. Den gamle normalisering
  (score / kunstnerens egen topscore, max af de to retninger) gjorde derfor et par stærkt, blot fordi den ene part er
  lille, og vægten afhang af retningen.
- Scoren er ikke en sandsynlighed og ikke en andel af fælles lyttere og må aldrig vises som procent.

### Krav
- **FR-011 Identitet.** MBID-opløsning er identitetsbevidst: nøgle `festival/kunstner-id` (ikke navn alene), med
  kandidater, metode (`override`, `unik`, `genre-kontekst`, `arv`) og datoer. Eksplicitte overrides i festivalens
  config (`bandMapIdentities`: navn → MBID eller `null` = »ikke på MusicBrainz«). Identiteter valideres hver 30. dag
  ved opslag på MBID: fusionerede id'er følges, og et id, hvis navn/aliasser ikke længere matcher, kasseres.
- **FR-012 Sidst kendte gode data.** Fejler et kald, bruges sidst hentede liste/genrer/lyttertal (markeret
  forældet); intet overskrives med tomt ved fejl.
- **FR-013 Status pr. kunstner** i `related.json`: `ok`, `forældet` (`stale`), `ingen-relationer` (hentet, tom),
  `fejl` (hentning fejlede, intet kendt), `intet-mbid`, `flertydigt`. Appen viser dækningen.
- **FR-014 Relationsmodel.** Pr. par gemmes separat: rå score i hver retning (`ab`, `ba`; `0` = hentet, ikke på
  listen; `null` = ukendt), direkte styrke `d` = rå / √(topA·topB) (symmetrisk, popularitetskorrigeret), fælles
  naboer `s` (cosinus over naboer, parret selv udeladt) med antal fælles `n`, tillid `conf` og `kind`
  (`direct`/`inferred`). Samlet vægt `w = 1 − (1 − d)(1 − ½·s)` (evidens lægges sammen; afledt tæller halvt) i stedet
  for `max`. I stedet for fast tærskel 0,08: alle direkte par, og afledte par kun blandt hvert navns 6 stærkeste med
  `n ≥ 3`.
- **FR-015 Direkte og afledt adskilles** i UI (fuld/stiplet linje, tekst) og i AI-prompten (»direkte lyttedata« vs.
  »afledt, svagere«). Styrke vises som stærk/middel/svag – aldrig procent.
- **FR-016 Genre-taksonomi.** Hierarkisk (familie → undergenre → genre), eksplicit ordbog over genrenavne – ingen
  ordlighed (»death metal« og »death rock« deler intet). Vægtet medlemskab ud fra MusicBrainz-stemmer (og
  programmets genrer); en kunstner kan høre til flere grupper.
- **FR-017 Tilpasset granularitet.** Grupperne vælges pr. festival: start med familier; dominerer én (> 40 %),
  splittes den i sine undergenrer (gentages). Copenhell bliver derved grupperet efter metal-undergenrer, Roskilde
  efter brede familier – uden festivalnavne i koden.
- **FR-018 Genre-placerede navne** (uden lyttedata) bevares, men vises tydeligt anderledes (hul boble) og forklares.
- **FR-019 Layout.** Layout-kanter adskilt fra viste kanter; genre-træk svækkes for navne med stærke lyttebånd; ingen
  dobbelte fjedre; isotrop skalering (samme faktor på alle akser); stabil placering, når navne kommer til
  (startposition og gruppeankre ud fra hash af id); etiketter uden overlap; knapper til drej, zoom og nulstil; ingen
  automatisk drejning efter et valg.
- **FR-020 Opdagelse.** Tre visninger af samme graf: **Genrekort**, **Kunstner** og **Min opdagelse** (forslag ud fra
  plan og ♥). Genrefiltre, søgning, få kanter som standard (alle for det valgte), forklaring af evidens og dækning.
  Boblens areal ∝ lyttere (med gulv), og ukendt lyttertal vises anderledes end nul.
- **FR-021 Validering.** Copenhell og Roskilde 2027 som regressionsdata; tests for flertydighed, API-fejl,
  asymmetri, sparsomme data og genre-placerede navne; målinger af naboskabsbevarelse, genre-samhørighed, stabilitet,
  etiket-overlap, plausible/usandsynlige par og ydelse på mobil – før/efter i `plan.md`.

## v3 – tre ægte forskellige visninger (2026-12-25)
Ejeren: Genrekort og Kunstner var næsten ens (samme koordinater, kamera, størrelser og fokuslogik; skift af visning
nulstillede ikke valget). Krav herunder erstatter FR-020's beskrivelse af visningerne; datamodellen (FR-011…FR-019) er
uændret og deles af alle tre.

- **FR-022 Genrekort.** Eget genre-drevet 3D-layout: hver genregruppe (festivalens tilpassede grupper – Copenhell:
  metal-undergenrer) er en tydeligt adskilt klynge med navn, også på mobil. Inden for en klynge ligger de mest
  genre-lige tættest. Musikalsk beslægtede familier (fx metal–punk, hiphop–r&b) ligger side om side, og fjerne
  familier (fx black metal og psykedelisk rock) på hver sin side af kuben (T28). Lytteforbindelser vises som standard og kan skjules (ejeren 2026-12-26: »På genrekort.. start med at vise lytteforbindelser default«). Tryk på et band åbner Kunstner med
  det band i centrum. Genrekortet påvirkes aldrig af, hvilket band der er valgt i Kunstner.
- **FR-023 Kunstner.** Eget radialt 3D-layout ud fra lyttedata alene: det valgte band i centrum, dets 5–15 mest
  relevante naboer omkring (stærkere = tættere på centrum); direkte (fuld linje) og afledte (stiplet) adskilt;
  genrefarven bevares som sekundær information. Vælges et andet band (tryk, søgning, liste), beregnes det lokale
  netværk på ny med det i centrum.
- **FR-024 Min opdagelse.** Viser kun ♥-markerede, planlagte og foreslåede bands: valgene i en indre ring, forslagene
  udenfor, nærmest de valg, der begrunder dem; hvert forslag forklares (hvilke valg, direkte/afledt, styrke).
- **FR-025 Tilstand og kamera pr. visning.** Hver visning har sin egen tilstand (Genrekort: filtre og
  forbindelser til/fra; Kunstner: centrum; Min opdagelse: ingen) og sit eget kamera, som huskes, når man skifter frem
  og tilbage. Nyt centrum i Kunstner nulstiller dets kamera.
- **FR-026 Validering.** Tests: visningerne giver forskellige koordinater; Genrekortets scene er den samme uanset valg;
  klyngerne er adskilte; Kunstner-radius falder med styrken og viser 5–15 naboer; Min opdagelse viser kun valg og
  forslag – på Copenhell og Roskilde 2027. Browser-tjek på iPhone og iPad.

## v4 – datagrundlag (2026-12-25)
Ejeren: en grundig forbedring af datagrundlaget – kunstneridentifikation, genreklassifikation og relationsalgoritmer –
uden ændringer af 3D-visualiseringen eller anden festivalfunktionalitet. Dækning må aldrig købes med validitet.

### Gennemgang før arbejdet (alle 110 kunstnere, Copenhell og Roskilde 2027)
Hver identitet blev slået op på MusicBrainz (land, område, type, udgivelsesår, aliasser, links til Wikidata/Discogs/
Spotify/Bandcamp) og holdt op mod festivalens egen beskrivelse (Roskilde: festivalens tekst og land; Copenhell: tekst
sammenfattet fra copenhell.dk – men for nogle navne fra en Wikipedia-artikel, der kan handle om en anden).
Fundne fejl: **Angel Dust** (tysk metal i stedet for Angel Du$t, Baltimore), **Bloodstain** (spansk i stedet for svensk
thrash fra 2023), **Haywire** (amerikansk thrash fra 1990 i stedet for Boston-hardcore fra 2023), **Putumayo**
(pladeselskabet Putumayo World Musics opsamlinger), **Atarashii Gakko!** (ikke fundet – står under sit japanske navn).
Uafgjorte: **bed, Kundo, Picture, Rigmor** (navnefæller) og **G Jones B2B Eprom** (to kunstnere). Genrer fra et forkert
Wikidata-opslag: **Krøyer** (»portrait« – maleren P.S. Krøyer), Angel Dust, Haywire (»hard rock« – et canadisk band).
Årsag: programmets genrer kommer fra et Wikidata-opslag på navnet alene, uafhængigt af MusicBrainz-identiteten.

### Krav
- **FR-027 Verificerede identiteter.** Hver identitet får en verifikationsstatus med evidens: `verified` (land/by/
  stil/år passer med festivalens beskrivelse eller en kurateret override med kilde), `consistent` (eneste kandidat,
  intet i strid), `conflict` (fx land i strid med festivalens beskrivelse – bruges ikke) og `unverified`. Overrides
  ligger i én fil for alle festivaler og årgange (`data/identity-overrides.json`) med begrundelse; `bandMapIdentities`
  i festivalens konfiguration virker fortsat.
- **FR-028 Sammensatte optrædener.** »A B2B B«, »A & B« o.l. kan angives som flere identiteter (`members`); lyttedata og
  genrer lægges sammen fra medlemmerne og markeres som sammensatte.
- **FR-029 Kanonisk kunstnerprofil.** Én profil pr. MusicBrainz-id (`data/artist-profiles.json`), genbrugt på tværs af
  festivaler og år: navn, aliasser, land, type, eksterne id'er (Wikidata, Discogs, Spotify), genrer pr. kilde
  med proveniens og dato. Berigelsen sker i pipelinen, aldrig i browseren.
- **FR-030 Kilder.** ListenBrainz forbliver primær kilde til lytterelationer, nu med to tidsvinduer (≈ 20 år og 5 år).
  MusicBrainz (genrer med stemmer, tags) og Wikidata (genrer, land og eksterne id'er for **den verificerede identitet**,
  ikke et navneopslag). Festivalens egen beskrivelse (kun festivalens tekst) som kurateret genrekilde via en eksplicit
  dansk ordliste; en Wikipedia-tekst kun, når dens Wikidata-post er identitetens egen. Last.fm undersøgt og fravalgt
  (ejerens beslutning 2026-12-25: kræver betaling); Discogs undersøgt og dokumenteret (plan).
- **FR-031 Genrer.** Synonymer og stavemåder normaliseres; kilder vægtes efter kvalitet og specificitet; brede tags
  (»rock«, »metal«, »electronic«) dæmpes, når en mere præcis undergenre i samme familie findes; tags uden
  musikgenre-betydning ignoreres. Programmets navnebaserede genrer bruges ikke, når identitetens egne kilder findes.
- **FR-032 To dimensioner.** *Publikumslighed* (lyttedata: direkte/afledt, som før) og *musikalsk lighed* (genrer og
  dokumenterede stiltræk) holdes adskilt i `related.json`: `links` (publikum, uændret format) og `musical` (genre). Hver
  relation har proveniens (`src`), evidenstype og tillid. Et band uden lyttedata kan få musikalske forslag, som aldrig
  vises som observerede lytterelationer.
- **FR-033 Bias og kalibrering.** Popularitetsbias, historiske vs. nyere data, store kunstneres overrepræsentation og
  kalibrering mellem kilder undersøges og dokumenteres med målinger; færre, bedre relationer foretrækkes.
- **FR-034 Drift.** Cache, høflig hastighed, proveniens og sidst kendte gode data for alle kilder; bagudkompatibelt
  `related.json` (`schema: 3`, nye felter kun tilføjet).
- **FR-035 Kvalitetsmål** (uden at forcere usikre match): 100 % af navnene i datamodellen; > 95 % validerede identiteter;
  > 95 % med meningsfuld genre; > 80 % med mindst én dokumenteret, relevant anbefaling; ingen kendte sammenblandinger.
  Måles af `scripts/network-quality.mjs`.
