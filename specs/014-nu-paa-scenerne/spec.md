# Feature 014 – Nu på scenerne

## Baggrund
Ejeren (2026-12-22), efter forslag fra andre festivalapps: »nu på scenerne er god – måske lige efter ens egen næste
event«. På pladsen vil man se, hvad der sker på alle scener lige nu – ikke kun i sin egen plan.

## Krav
- **FR-001** Under plan-bjælken (lige efter nedtællingen til ens egen næste koncert, spec 013) vises »Nu på scenerne«:
  ét felt pr. scene i festivalens rækkefølge med **nu** (navn, »til kl. HH:MM«) og **næste** (navn, kl., »om N min«).
- **FR-002** Vises både i hele programmet og i »Min plan«, men kun når der sker noget: en scene spiller nu, eller en
  koncert starter inden for 3 timer. Før festivalen, mellem dagene og bagefter er den skjult.
- **FR-003** Koncerter i ens plan er markeret (planens farve og »I din plan«), så man kan se dem blandt de andre.
- **FR-004** Kun tider fra programmet (constitution II). Scener uden noget nu eller inden for 3 timer udelades.
  Koncerter uden scene samles under »Scene ikke oplyst«.
- **FR-005** Tid og nat som i spec 013: festivalens lokale tid (`site.json` `timeZone`), natten hører til dagen før.
- **FR-006** Opdateres hvert 30. sekund, kun mens siden er synlig; ingen `aria-live` (for snakkesalig) – en navngiven
  region, som skærmlæsere kan finde.
- **FR-007** Offline, intet sendes (constitution IV, VIII). Ingen festivalnavne i koden (I).

## Uden for scope
Gåtid mellem scener, kort og påmindelser.
