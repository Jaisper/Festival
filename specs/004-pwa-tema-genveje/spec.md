# Feature 004 – PWA, festivalfarver og hjemmeskærmsgenveje

**Status**: I gang · **Oprettet**: 2026-12-18 · **Constitution**: 1.0.0 (I, VI, VIII)

## Formål
Én PWA med festivalvælger, hvor hver festival vises i sine egne farver og kan lægges som sit eget ikon på
hjemmeskærmen for hurtig adgang.

## Brugerscenarier
1. Jeg åbner appen og ser Copenhell (sort), Roskilde (orange) og Smukfest med datoer og nedtælling.
2. Jeg åbner Copenhell og vælger »Læg på hjemmeskærm«. Ikonet »CH« i Copenhells farver åbner direkte i Copenhell.
3. På iPhone får jeg en vejledning: Del → Føj til hjemmeskærm.
4. På Android viser et langt tryk på app-ikonet genveje til alle tre festivaler.

## Krav
- **FR-001** Festivalvælger (`app/index.html`) med et kort pr. festival i festivalens farver.
- **FR-002** Festivalside pr. festival (`app/f/<id>/`) genereret fra config, med:
  - eget `manifest.webmanifest` (`id: festival-<id>`, `start_url`/`scope` = siden, `theme_color` = brand)
  - `apple-touch-icon` (180 px), `apple-mobile-web-app-title` = festivalens kortnavn
  - farver som CSS-variabler inline (ingen farveblink ved opstart)
- **FR-003** Ikoner pr. festival: 180, 192, 512 og maskable 512, genereret fra monogram og farver.
- **FR-004** App-manifestet har `shortcuts` – én pr. festival.
- **FR-005** Knappen »Læg på hjemmeskærm« bruger `beforeinstallprompt`, hvor den findes; ellers vises vejledning
  (iOS: Del → Føj til hjemmeskærm). Skjules, når appen kører som installeret.
- **FR-006** Offline: service worker cacher appens skal, festivalsider og data.
- **FR-007** Kontrast efter WCAG AA testes for hver festivals farver.
- **FR-008** Senere i feature: program, tidslinje, plan og konflikter (når 002 leverer data).

## Succeskriterier
- Hver festival kan installeres som eget ikon på iPhone og Android og åbner direkte i festivalen.
- `npm test` er grøn: kontrast, manifester, ikoner, ajour-status, ingen festivalnavne i app-koden.
