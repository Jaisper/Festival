# Plan – 018 Snyd

## Constitution Check (1.4.0)
- **I** Ingen festivalnavne. ✔  **II** Klassiske regler, valgt af ejeren. ✔  **IV** Kun på telefonen. ✔
- **V** Ingen tredjepartsscripts. ✔  **VI** Knapper med tekst, `aria-pressed` på valg. ✔  **VIII** Offline (SW-skal). ✔
- **IX** Tælling med jokere, afgørelse, taber, ude og vinder testes i Node. ✔

## Design
- `app/js/snyd.js` (uden DOM): `count`, `matches`, `resolve`, `loseDie`, `active`, `winner`, `onTable`, `bidLabel`.
- `app/js/snyd-app.js`: opsætning, ryst/kig pr. spiller, budrunde, Snyd-formular, løft, vinder. Genbruger `dice-cup.js`.
- `app/snyd/index.html`, CSS, forside-ikon, SW + navnetest, VERSION op.
