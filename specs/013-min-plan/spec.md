# Feature 013 – Vis min plan med nedtælling

**Status**: Spec · **Oprettet**: 2026-12-21 · **Constitution**: 1.4.0 (I, II, IV, VI, VIII, IX)

## Formål
Ejeren: »Vi skal lave en ›vis min plan‹ med aktuelt valgte plan – og hvor der øverst står en bar med hvor lang tid der
er til næste aktivitet – hvem, scene, nedtælling.«

På pladsen er spørgsmålet ikke »hvad er hele programmet«, men »hvad skal jeg nu, hvor, og hvor længe er der til«.

## Brugerhistorie
Som festivalgænger med en plan vil jeg trykke »Vis min plan« og kun se mine egne koncerter, dag for dag, med en bar
øverst, der siger, hvem der er den næste, på hvilken scene, og tæller ned – så jeg kan nå den uden at lede i programmet.

## Krav
- **FR-001** I plan-bjælken står knappen »Vis min plan«, når planen har mindst ét navn. Den skifter festivalsiden til
  en visning med kun planens koncerter; »Vis hele programmet« skifter tilbage. Valget huskes ikke mellem besøg
  (siden åbner altid med hele programmet), men adressen får `#min-plan`, så visningen kan lægges som bogmærke.
- **FR-002** Min plan vises dag for dag og efter starttid: tid (start–slut), navn og scene – samme kort som i
  programmet, så + (fjern fra plan), ♥ og ♫ virker som før. Koncerter uden tid står efter dagens tidsatte under
  »Tid kommer senere«; koncerter uden dag under »Dag annonceres senere«.
- **FR-003** Nedtællingsbaren står øverst i Min plan (fast, også når man ruller) og viser:
  - **Nu**: koncerter i planen, der spiller lige nu – navn, scene og »slutter kl. 21:45«;
  - **Næste**: den næste koncert i planen, der ikke er startet – navn, scene, starttid og nedtælling
    (»om 2 t 14 min«, under en time »om 14 min«, under et minut »starter nu«);
  - flere koncerter samme tid (overlap) vises som »Næste: A · Orange / B · Arena« med samme nedtælling.
- **FR-004** Før festivalen: baren tæller ned til planens første tidsatte koncert (»om 187 dage«). Er der ingen tider
  endnu, tæller den ned til festivalens første dag og siger, at spilletiderne ikke er ude (constitution II – ingen
  gættede tider). Er alt med tid i planen spillet, men festivalen ikke slut: »Ikke flere koncerter med tid i din plan
  lige nu.« Først efter festivalens sidste nat: »Din plan er slut – tak for i år.«
- **FR-005** Tider er festivalens lokale tid (Danmark). Natten hører til festivaldagen før – ejeren: »nat – samme dag –
  helt frem til 04:00« (programmets regel fra spec 008 går til 05:59, så den dækker): en koncert kl. 01:00 eller 04:00
  på »fredag« er natten til lørdag. Nedtællingen regnes mod telefonens ur, også hvis telefonen står i en anden tidszone.
- **FR-006** Nedtællingen opdateres hvert 30. sekund (hvert sekund det sidste minut) og når siden bliver synlig igen.
  Den kører kun, mens Min plan vises (sparer strøm).
- **FR-007** Overlap: to koncerter i planen, der spiller samtidig, markeres i listen med »Overlapper med …«, så man kan
  vælge.
- **FR-008** Alt sker i browseren ud fra programmet og planen, som allerede er gemt – virker offline (VIII), sender
  intet (IV). Ingen festivalnavne i koden (I); farver fra festivalens tema, kontrast som resten (VI).
- **FR-009** Nedtællingsbaren læses op for skærmlæsere som én samlet sætning og annoncerer kun skift (ny »næste«), ikke
  hvert minut.

## Uden for scope
Påmindelser/notifikationer (kræver tilladelser og en service worker-timer – evt. senere), gåtid mellem scener, venners
planer i nedtællingen.

## Succeskriterier
- Med en Smukfest-plan (som har tider) viser baren den rigtige næste koncert og nedtælling på alle tider af døgnet,
  også efter midnat.
- Med en plan uden tider (fx Copenhell nu) lover baren ingen tider.
