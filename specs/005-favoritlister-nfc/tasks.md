# Tasks – feature 005

## Revision 1 – delte planer via link og NFC
- [X] T001 `plans.js`: initialer, kodning/afkodning af plan-link, validering mod lineup, farver + tests
- [X] T002 »Del plan« altid synlig; panel med initialer, delingsark/kopiér, Skriv NFC-tag (Web NFC)
- [X] T003 Åbning af plan-link gemmer vennens plan; mærkater med initialer i kunstnerboksene; fjern ven
- [X] T004 Service worker (ny fil i shell), CHANGELOG, CLAUDE.md

## Revision 2
- [X] T005 Plan som fil: `planFile`, `planFileName`, `readPlanText` i `plans.js` + tests; »Del som fil« og »Importér« (FR-016–017)

## Senere – Platform-API
- [ ] T010 Signerede lister med fast URL, følg og »+3 siden sidst« (FR-001–008)
- [X] T011 QR-kode genereret lokalt (FR-006) – `app/js/qr.js`, »Vis QR-kode« i del-panelet med initialerne ved siden af
