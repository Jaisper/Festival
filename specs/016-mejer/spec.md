# Feature 016 – Mejer (raflebæger)

## Baggrund
Ejeren (2026-12-22): »Lad os starte med mejer! Lav en fed raflebæger grafik med lyd til – terninger ændres kun når der
rystes med lyd!« Mejer er det gamle danske bluff-terningespil med to terninger og et bæger.

## Krav
- **FR-001** Egen side `mejer/` (link fra forsiden): et raflebæger i læder på et grønt raflebræt, to terninger under.
- **FR-002** Terningerne ændres **kun** når der rystes – med knappen »Ryst«. Rysten lyder som terninger i et
  læderbæger, og bægeret sættes i bordet med et dunk; først da ligger de nye terninger. (Ændret 2026-12-22: telefonens
  bevægelse bruges ikke – »Fint bare at trykke på ryst knap – den ryster let når den sendes videre«.)
- **FR-003** Hold fingeren på bægeret for at kigge i skjul – bægeret løftes helt fri af terningerne; slip, og det
  lukker. »Løft« viser terningerne for alle. (Ændret 2026-12-22: »Kig skal lige lidt højere op – kan ikke se terninger«.)
- **FR-004** Buddet siges højt – appen viser og vælger ikke meldinger (ejeren 2026-12-22: »behøver ikke vise/vælge
  melding – det siger man højt«). Knapperne er Ryst, Kig og Løft; efter et løft ryster man for at gå videre.
- **FR-005** Mejers rækkefølge (højest først): Mejer (2-1), Lille Mejer (3-1), par 6 … par 1, derefter 65, 64 … 32
  (højeste terning først). Mejer kan ikke slås – den næste må løfte. Reglerne står på siden.
- **FR-006** Lyden laves i telefonen (Web Audio, ingen lydfiler) og kan slås fra (huskes). Intet sendes; virker offline.
- **FR-007** Tilgængelighed: alle handlinger er knapper; terningerne læses op, når de ses (»6 og 5 – 65«); ved
  »reducér bevægelse« ryster bægeret kun lidt.
- **FR-008** Tilfældighed fra `crypto.getRandomValues` (ingen skæve terninger).

## Uden for scope
Liv/point, flere telefoner koblet sammen, varianter (fx 3-2 »Fælles skål«).
