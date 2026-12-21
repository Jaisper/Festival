# Plan – feature 012

## Constitution Check
| Princip | Opfyldt ved |
|---|---|
| I Festival som data | Kun `festivals/heartland/config.json` + `order` i tre configs; ingen kode nævner festivalen (testet) |
| II Ingen opdigtede fakta | Datoer, by og adresser fra heartlandfestival.dk; farver markeret som pladsholder; ingen favoriteksempler |
| VI Festivalens egen identitet | Egen festivalside, eget ikon og manifest; farver erstattes med Heartlands egne |
| IX Testdisciplin | Schema, kontrast, manifest og scope-test (syv festivaler) |

## Trin
1. Config + `order` (Tinderbox 5, NorthSide 6, Distortion 7); `scripts/build_icons.py`; `npm run build`.
2. Constitution 1.3.0: scope med Heartland.
3. Programkilde: `probe.yml` med `spotify-find` (officiel playliste?) og programsiden, når navnene kommer.
