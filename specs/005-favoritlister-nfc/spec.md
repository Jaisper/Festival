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
