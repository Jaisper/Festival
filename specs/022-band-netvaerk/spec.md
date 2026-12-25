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
