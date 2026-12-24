# Plan – 021 Dage som sider

## Constitution Check (1.4.0)
- **I** Slås til i config (`dayPager`), ingen festivalnavne i koden. ✔  **II** Intet nyt indhold. ✔
- **IV/V** Intet sendes; ingen scripts udefra. ✔  **VI** Faner er knapper med `aria-current`, `inert` på skjulte dage. ✔
- **VIII** Offline: ny fil i SW-skallen. ✔  **IX** `todayIndex` og `tabLabel` testes i Node; browser-tjek. ✔

## Design
- `app/js/day-pager.js`: `dayPager(pages, { start, label, onChange })` – faner + spor med scroll-snap, højde = aktiv dag.
- `schedule.js`: `todayIndex(dates, tz, now)`, `tabLabel(label, iso)`.
- `program.js`: sektioner får `data-tab`; hele programmet og »Min plan« pakkes i pageren, når `festival.dayPager`.
- CSS: `.pager-tabs` (sticky under `--pager-top` = plan-bjælkens højde), `.pager-track`, scener stablet i pageren.
