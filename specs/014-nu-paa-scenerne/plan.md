# Plan – 014 Nu på scenerne

## Constitution Check (1.4.0)
- **I** Ingen festivalnavne: generisk i `schedule.js`/`stages-now.js`/`program.js`. ✔
- **II** Kun tider fra programmet; scener uden tider vises ikke. ✔
- **IV** Intet nyt gemmes eller sendes. ✔
- **V** Ingen tredjepartsscripts. ✔
- **VI** Temaets farver (kort = surface/on-surface); kontrast som de øvrige kort. ✔
- **VIII** Offline: kun hentet programdata. ✔
- **IX** `stagesNow` testes i Node (nu/næste, 3-timers-horisont, nat efter midnat, scene-rækkefølge, uden scene). ✔

## Design
- **`schedule.js`**: `allSlots(program, timeZone)` (alle tidsatte koncerter som tidspunkter) og
  `stagesNow(slots, now, { horizon = 180 })` → `[{ stage, live, next }]` i scenernes rækkefølge.
- **`stages-now.js`** (ny): `stagesBoard({ getSlots, isPlanned, now })` → `{ node, start, stop, refresh }`; tikker hvert
  30. sekund, kun når synlig.
- **`program.js`**: tavlen lægges lige efter plan-bjælken (og nedtællingen), i begge visninger; planændringer opdaterer
  markeringen.
- **CSS**: `.stages-now` gitter af små scenekort.
- **SW**: ny fil i `SHELL_URLS` + navnetesten; VERSION op.
