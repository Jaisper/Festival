# Plan – 017 Yatzy

## Constitution Check (1.4.0)
- **I** Ingen festivalnavne. ✔  **II** Klassiske skandinaviske regler, intet opfundet. ✔
- **IV** Initialer og pointkort gemmes kun på telefonen (`localStorage`); intet sendes. ✔
- **V** Ingen tredjepartsscripts eller filer – bægeret og lyden er vores egne. ✔
- **VI** Knapper med tekst, tabel med overskrifter, kontrast som Mejer. ✔  **VIII** Offline i SW-skallen. ✔
- **IX** Alle 15 rækker, bonus, total, vinder og initialer testes i Node. ✔

## Design
- `app/js/dice-cup.js`: bæger (SVG), terningeflader, lyd (rasl/dunk), lyd-knap – flyttet ud af Mejer og delt.
- `app/js/yatzy.js` (uden DOM): `ROWS` med `score(dice)`, `upperSum`, `bonus`, `total`, `filled`, `winners`, `initials`.
- `app/js/yatzy-app.js`: opsætning, bræt + bakke, pointkort, fortryd, gemt spil.
- `app/yatzy/index.html`, CSS, forside-ikon, SW + navnetest, VERSION op.
