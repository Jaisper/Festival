# Feature 003 – Ugentligt nyhedsbrev om nye kunstnere

**Status**: Hurtig start implementeret – se plan.md/tasks.md (prioritet: høj – Copenhell og Roskilde annoncerer 2027-navne nu) · **Oprettet**: 2026-12-18
**Constitution**: 1.0.0 (II, III, IV)

## Formål
Brugere, der tilmelder sig en eller flere festivaler, får én gang om ugen en oversigt over ugens nye navne.

## Brugerscenarier
1. Jeg åbner Copenhell i appen, trykker »Tilmeld«, skriver min e-mail og bekræfter via link i mailen.
2. Hver uge får jeg én mail med nye navne for de festivaler, jeg følger – grupperet pr. festival.
3. Jeg afmelder én festival eller alle med ét klik i mailen; mine data slettes ved fuld afmelding.

## Krav
- **FR-001** Tilmelding pr. festival via Platform-API (`POST /subscribe`), dobbelt opt-in med bekræftelseslink.
- **FR-002** Ugentligt job samler `Performance` med `firstSeen` inden for de seneste 7 dage pr. festival.
- **FR-003** Mailen viser pr. navn: kunstner, genre (hvis kendt), dag/scene (hvis kendt), Spotify-link, link til
  kunstneren i appen. Afsenderen fremstår i festivalens farve i mailens topbånd.
- **FR-004** Uger uden nye navne for en abonnents festivaler: ingen mail.
- **FR-005** Afmeldingslink pr. festival og samlet; `List-Unsubscribe`-header.
- **FR-006** Gemt pr. abonnent: e-mail, festival-ID'er, bekræftet-tidspunkt, afmeldingstoken. Intet andet.
- **FR-007** Web push som tilvalg (kræver hjemmeskærmsapp på iPhone, iOS 16.4+).

## Hurtig start (før appens Platform-API er klar)
Generalisér `copenhell_agent.py` fra CopenHell-repoet til Copenhell + Roskilde + Smukfest, kør ugentligt i Actions
og send til en manuelt vedligeholdt modtagerliste i GitHub Secrets. Modtagerne flyttes til Platform-API senere.

## Åbne punkter
- [X] Ugedag og klokkeslæt: fredag kl. 17 (dansk tid)
- [ ] Mailtjeneste (transaktionel, EU-data, SPF/DKIM på eget domæne)
- [ ] Domæne til afsender
