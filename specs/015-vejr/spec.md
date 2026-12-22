# Feature 015 – Vejret de næste timer

## Baggrund
Ejeren (2026-12-22): »Vejrudsigt indenfor de næste timer spændende – måske som lille vejr ikon – der er link til dmi
lokalt for området«.

## Krav
- **FR-001** Under festivalens navn: et lille vejrfelt – ikon, temperatur nu og stedet (fx »⛅ 14° Skanderborg«) og de
  næste 6 timer i én linje: »Tørt de næste 6 t«, »Regn fra kl. 16« eller »Regn nu«.
- **FR-002** Feltet er et link til DMI's lokale udsigt for området (åbner DMI i ny fane).
- **FR-003** Prognosen er DMI's egen model (HARMONIE, `dmi_seamless`) hentet via Open-Meteo (gratis, ingen nøgle,
  CC BY 4.0 – kilden nævnes ved feltet).
- **FR-004** Sted pr. festival i config (`weather`: koordinater, stednavn, DMI-link, kilde) – ingen festivalnavne i koden.
  Koordinater og GeoNames-id fra Wikidata (2026-12-22).
- **FR-005** Data: kun festivalens koordinater sendes, fra telefonen, når festivalsiden åbnes – ingen persondata, ingen
  cookies (Open-Meteo ser telefonens IP-adresse som ved ethvert opslag). Svaret gemmes i 30 min på telefonen.
- **FR-006** Offline eller fejl: sidste svar vises, hvis det er under 6 timer gammelt (»for 2 t siden«); ellers vises
  feltet ikke. Siden venter aldrig på vejret.
- **FR-007** Ikonet læses op som tekst (»Delvist skyet, 14 grader«); intet blinker eller bevæger sig.

## Usikkert
DMI-linkenes form (`dmi.dk/lokation/show/DK/<GeoNames-id>/<By>/`) kunne ikke åbnes herfra – tjekkes af ejeren.
