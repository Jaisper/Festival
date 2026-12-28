# Feature 005 – Favoritlister med navn, signatur, NFC og QR

**Status**: Planlagt · **Oprettet**: 2026-12-18 · **Constitution**: 1.0.0 (III, IV, V)

## Formål
Del dine favoritter for en festival med venner via NFC-tag, QR eller link. Listen bærer dit navn og din signatur
og opdateres hos alle, der følger den, når du ændrer den.

## Brugerscenarier
1. Jeg hjerter kunstnere på Roskilde, trykker »Del min liste«, skriver »Jesper« og får et link, en QR-kode og
   mulighed for at skrive et NFC-tag.
2. En ven scanner mit tag eller min QR, ser »Jespers favoritter – Roskilde 2027, signeret« og trykker »Følg«.
3. Jeg tilføjer tre navne. Næste gang min ven åbner appen, står der »+3 siden sidst« og overlap med vennens plan.

## Krav
- **FR-001** Liste pr. festival/år med fast ID og fast URL `…/l/<id>` – NFC-tag og QR skal aldrig skrives om.
- **FR-002** Nøglepar (ECDSA P-256, WebCrypto) genereres på enheden; den private nøgle forlader aldrig enheden
  (backup-kode til ny telefon).
- **FR-003** Hver version = `{listId, editionId, artistIds[], displayName, color, version, updatedAt}` signeret;
  Platform-API afviser versioner uden gyldig signatur fra listens `publicKey`.
- **FR-004** Appen viser visningsnavn + kort fingeraftryk af `publicKey` og »signeret«-markering.
- **FR-005** NFC: skriv tag via Web NFC (Chrome på Android); på iPhone vejledning til at skrive URL'en med en
  NFC-app. Læsning sker uden app (iPhone XS+ og Android åbner URL'en).
- **FR-006** QR-kode genereres lokalt i appen (ingen ekstern tjeneste).
- **FR-007** »Følg« gemmes lokalt; appen henter listerne ved åbning og viser ændringer siden sidst.
- **FR-008** Ejeren kan slette listen; lister er ulistede og ikke søgbare.

## Begrænsning
Telefon-til-telefon via NFC er ikke muligt fra en webapp på iPhone. QR er primær vej mellem to iPhones.

## Revision 1 – delte planer via link og NFC, uden server (ejerens ønske, 2026-12-19)
Ejeren vil dele sin plan med venner og se flere personers planer på programmet, fx »JL« som en grøn prik i hver
kunstnerboks. Den fulde løsning ovenfor (signerede lister, der følges og opdateres) kræver Platform-API; denne
revision bygges først og er et øjebliksbillede, som modtageren selv åbner.
- **FR-010** »Del plan« er altid synlig. Man skriver sine initialer (1–3 tegn, gemt lokalt) og får et link
  `…/f/<id>/#plan=<data>` med initialer, festival, år og kunstner-id'er – ingen andre data.
- **FR-011** Deling via telefonens delingsark (link + planen som tekst), ellers kopieres linket.
- **FR-012** NFC: på telefoner med Web NFC (Chrome på Android) kan linket skrives på et NFC-tag. Læsning kræver
  ingen app: iPhone og Android åbner linket. Uden Web NFC vises knappen ikke.
- **FR-013** Når et plan-link åbnes, gemmes vennens plan lokalt (pr. festival og år) under initialerne; et nyt link
  med samme initialer erstatter den gamle. Kun id'er fra festivalens lineup accepteres; højst 400.
- **FR-014** Hver kunstnerboks viser en farvet mærkat med initialerne for hver ven, der har kunstneren i sin plan.
  Hver ven får sin egen farve; teksten har mindst 4,5:1 kontrast (farve er ikke eneste kendetegn).
- **FR-015** Venners planer kan fjernes enkeltvis (×) eller alle på én gang (»Fjern alle«, med bekræftelse). De står i
  plan-bjælken, ikke gemt i »Del plan«. Kun på denne telefon; vennens egen plan røres ikke (ejeren 2026-12-28:
  »Man skal kunne resette andres planer«).

## Revision 2 – plan som fil (ejerens ønske, 2026-12-20)
- **FR-016** »Del som fil« i del-panelet: planen som læsbar JSON (`plan-<initialer>-<festival>-<år>.json`) med samme
  felter som linket (`v, n, f, y, a`) plus selve linket. Delingsark med fil, hvor telefonen kan; ellers gemmes filen.
- **FR-017** »Importér« på samme linje som »Del plan«: vælg en plan-fil – eller en tekstfil med et plan-link – og
  vennens plan vises med initialer som ved et link. Kun samme festival og år, kun id'er i lineup'en (II); højst 200 kB.

Begrænsning: et link er et øjebliksbillede – ændrer vennen sin plan, skal den deles igen. Automatisk opdatering og
signatur (FR-001–008) kommer med Platform-API.
