# Plan – feature 005, revision 1 (delte planer via link og NFC)

## Constitution Check
- **I Festival som data**: ingen festivalnavne i koden; linket bærer festival-id og år fra siden.
- **III Statisk først**: ingen server – planen ligger i linkets fragment (`#plan=`), som aldrig sendes til en server.
- **IV Dataminimering**: kun initialer og kunstner-id'er; venners planer gemmes kun lokalt og kan fjernes.
- **V Ejerskab via signatur**: gælder lister på Platform-API. Et link er et lokalt øjebliksbillede, som modtageren
  selv åbner; intet gemmes centralt. Signerede lister forbliver FR-001–008.
- **VI Kontrast**: mærkaternes tekstfarve vælges, så kontrasten er mindst 4,5:1 (testet).
- **IX Tests**: kodning/afkodning, validering og farver i `tests/plans.test.mjs`.

## Opbygning
- `app/js/plans.js` (uden DOM): `cleanInitials`, `encodePlan`, `decodePlan`, `friendColor`, `inkOn`, nøgler.
- `app/js/program.js`: »Del plan« altid synlig, panel med initialer, Del, Skriv NFC-tag, venners planer; mærkater.
- `app/js/festival.js`: et `#plan=`-fragment åbner ikke kort-fokus.
