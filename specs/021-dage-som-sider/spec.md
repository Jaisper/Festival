# Feature 021 – Dage som sider (forsøg)

## Baggrund
Ejeren (2026-12-24): »Forsøg – prøv først på Copenhell: man swiper mellem dagene højre/venstre – giver bedre plads til
egne dagsplaner etc.«

## Krav
- **FR-001** Slås til pr. festival med `dayPager: true` i config; først Copenhell, siden 2026-12-24 alle festivaler
  (ejeren: »Slå swipe til for alle festivaler«).
- **FR-002** Programmet viser én dag ad gangen; swipe til højre/venstre skifter dag (browserens egen scroll-snap).
- **FR-003** Dag-faner (»Ons 23/6« …) foroven, der bliver hængende lige under plan-bjælken; tryk skifter dag.
- **FR-004** Åbner på i dag under festivalen (00–06 hører til dagen før), ellers første dag.
- **FR-005** Det samme i »Vis min plan«; dagen huskes, når planen ændres.
- **FR-006** Siden er lige så høj som den dag, man står på; er man langt nede, rykkes den nye dag op under fanerne.
- **FR-007** Inde på en dag står scenerne under hinanden (ikke sidelæns), så et swipe altid betyder næste dag.
- **FR-009** Fanen »Alle« (først) viser alle dage under hinanden som før – fx for at gå hele programmet igennem til
  AI-anbefalingerne. Valget huskes på telefonen (ejeren 2026-12-24: »Man skal også kunne vælge Alle så hele program
  vises ift ai anbefalinger«).
- **FR-008** Kun dagen på skærmen kan nås med tastatur/skærmlæser (`inert` på de andre); fanerne er knapper med
  `aria-current`.
- **FR-010** Fanen »Mine dage« (efter »Alle«, slås til med `dayPick: true`; Copenhell og Roskilde): til billetter med
  valgfri dage. Første tryk folder en række ud under fanerne med festivalens dage som afkrydsningsknapper
  (`aria-pressed`) og »Færdig«. Hvert tryk slår igennem med det samme: de valgte dage står under hinanden, fanens
  tekst bliver fx »Mine dage: Tor + Lør«, og slås alle dage fra, vises »Alle« (ejeren 2026-12-26: »Når dage slås fra
  forsvinder de ikke..«). Et tryk på fanen, mens den vises, åbner valget igen. Et tryk på en enkelt dag virker som før. Valget
  huskes på telefonen pr. festival og år og deles af »Vis program« og »Vis min plan« (ejeren 2026-12-26: »der sælges
  2 dages billetter – valgfri dage. Så man skal kunne vælge mere end en dag i top bar med dage!« og »Det samme kan
  man sgu nu på roskilde!«).
