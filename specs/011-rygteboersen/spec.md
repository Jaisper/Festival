# Feature 011 – Rygtebørsen (version 1)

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
