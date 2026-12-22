# Plan – 016 Mejer

## Constitution Check (1.4.0)
- **I** Ingen festivalnavne – et spil for hele appen. ✔
- **II** Ingen fakta at opfinde; reglerne er det klassiske Mejer. ✔
- **IV** Intet sendes eller gemmes ud over lyd til/fra i `localStorage`. ✔
- **V** Ingen tredjepartsscripts eller lydfiler – Web Audio og SVG i egen kode. ✔
- **VI** Appens egne farver; knapper og tekst ≥ 4,5:1. ✔
- **VIII** Offline: siden er i SW-skallen. ✔
- **IX** Mejers værdier, rækkefølge, navne og meld-regler testes i Node. ✔

## Design
- `app/js/mejer.js` (uden DOM): `roll(rand)`, `value(dice)`, `rank(v)`, `label(v)`, `beats(a, b)`, `bidsAbove(v)`,
  `verdict(actual, bid)`.
- `app/js/mejer-app.js`: bæger (SVG), terninger, ryst (knap + `devicemotion`), lyd (Web Audio: rasl, dunk), kig/løft,
  meld og løft/tro.
- `app/mejer/index.html`, CSS, link fra forsiden; SW-skal + navnetest; VERSION op.
