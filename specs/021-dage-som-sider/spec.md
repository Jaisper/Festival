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
