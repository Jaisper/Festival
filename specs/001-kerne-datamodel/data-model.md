# Datamodel – feature 001

| Entitet | Felter | Lagring |
|---|---|---|
| Festival | `id`, `name`, `shortName`, `monogram`, `city`, `website`, `programUrl`, `theme` | `festivals/<id>/config.json` |
| Edition | `year`, `start`, `end`, `source`, `verify`, (senere) `days[]` med nøgle, label, dato | i festival-config |
| Stage | `id`, `name`, `order`, valgfri `lat`/`lng` | `app/data/<id>/<år>/lineup.json` |
| Artist | `id` (slug), `name`, `spotifyId?`, `genres[]`, `country?`, `description?`, `descriptionSource?` | `app/data/artists.json` (global) |
| Performance | `id`, `artistId`, `stageId?`, `day?`, `start?`, `end?`, `effectiveDay?`, `status` (announced/scheduled/cancelled), `firstSeen`, `url` | `app/data/<id>/<år>/lineup.json` |

## Regler
- `Performance.id` = `<festival>-<år>-<artistId>`; flere optrædener af samme kunstner får suffiks `-2`, `-3`.
- `firstSeen` (ISO-dato) sættes af pipelinen og bevares ved hver kørsel.
- `status: announced` = navn kendt, dag/tid ukendt. Appen viser »Dag annonceres senere«.
- Brugerdata (UserPlan, FavoriteList, Following, Subscription) er beskrevet i 004, 005 og 003.
