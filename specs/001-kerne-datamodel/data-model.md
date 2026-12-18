# Datamodel – feature 001

| Entitet | Felter | Lagring |
|---|---|---|
| Festival | `id`, `name`, `shortName`, `monogram`, `city`, `website`, `programUrl`, `theme` | `festivals/<id>/config.json` |
| Edition | `year`, `start`, `end`, `source`, `verify`, (senere) `days[]` med nøgle, label, dato | i festival-config |
| Day | `key`, `label`, `date?` (festivaldag) | `app/data/<id>/<år>/lineup.json` |
| Stage | `id`, `name`, `order`, valgfri `defaultDuration` (min), `lat`/`lng` | `app/data/<id>/<år>/lineup.json` |
| Artist | `id` (slug), `name`, `spotifyId?`, `genres[]`, `country?`, `description?`, `descriptionSource?` | `app/data/artists.json` (global) |
| Performance | `id`, `artistId`, `stageId?`, `day?`, `start?`, `end?`, `effectiveDay?`, `status` (announced/scheduled/cancelled), `firstSeen`, `url` | `app/data/<id>/<år>/lineup.json` |

## Regler
- `Performance.id` = `<festival>-<år>-<artistId>`; flere optrædener af samme kunstner får suffiks `-2`, `-3`.
- `firstSeen` (ISO-dato) sættes af pipelinen og bevares ved hver kørsel.
- `status: announced` = navn kendt, dag/tid ukendt. Appen viser »Dag annonceres senere«.
- `day` er festivaldagen: 01:00 fredag = fredag nat (sorteres efter 23:59). Schema: `schemas/lineup.schema.json`.
- Ældre årgange konverteres fra de gamle apps med `scripts/convert_cached_lineup.mjs` og `festivals/<id>/archive/<år>.json`.
- Brugerdata (UserPlan, FavoriteList, Following, Subscription) er beskrevet i 004, 005 og 003.
