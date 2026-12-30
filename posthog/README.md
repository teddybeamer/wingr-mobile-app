# RevenueCat-events på brugerens PostHog-profil

Appen giver RevenueCat sit PostHog-ID (`$posthogUserId`). RevenueCat sender derefter abonnementsevents til samme profil som appens egne events, også når brugeren opsiger hos Apple og aldrig åbner appen igen.

| Fil | Indhold |
|---|---|
| `lib/analytics-identity-core.ts` | Koblingen: hvornår ID'et sendes, tømmes og prøves igen |
| `lib/analytics-identity.ts` | Forbinder den med PostHog- og RevenueCat-SDK'erne |
| `posthog/revenuecat-events.hog` | Transformation 1: kobler, renser og kasserer |
| `posthog/revenuecat-guard.hog` | Transformation 2: kasserer det, nr. 1 ikke fik renset |

## 1. PostHog, trin for trin

Menunavne kan afvige lidt fra det, du ser.

1. Opret en ny **organisation** på EU Cloud: **WiNGR Sandbox**. Gratisplanen har kun ét projekt pr. organisation, men man kan have flere organisationer. Testkøb skal hertil, fordi RevenueCats dokumenterede events ikke har noget felt, der viser sandbox.
2. Åbn **WiNGR Sandbox** → **Data pipelines → Transformations → New → Custom transformation**.
3. Navn: `RevenueCat events`. Sæt ingen filtre. Koden lader selv appens egne events passere.
4. Erstat hele koden med indholdet af `posthog/revenuecat-events.hog`. Ret `let environment := 'production'` til `'sandbox'`.
5. Kør de tre tests nedenfor i testpanelet, før du aktiverer den. Opret derefter transformation nr. 2, `RevenueCat guard`, med indholdet af `posthog/revenuecat-guard.hog`. Den skal ligge **sidst**. Ligger den først, kasserer den alle `rc_*`-events, og det ses med det samme i testen.
6. Gentag trin 2-5 i **produktionsprojektet** med `'production'`. Gem begge **deaktiveret**. Aktivér dem, når den nye appversion frigives (se afsnit 3): **først `RevenueCat events`, derefter `RevenueCat guard`**. PostHog flytter en transformation bagerst, når den aktiveres, så den sidst aktiverede kører sidst. Aktiveres nr. 1 igen senere, skal nr. 2 slås fra og til bagefter.
7. Se efter aktivering på fanerne **Metrics** og **Logs**. `failed` skal være 0: fejler nr. 1, sender PostHog eventet uændret videre, og nr. 2 kasserer det.
8. Åbn det første rigtige `rc_*`-event, og tjek, at der ikke er ukendte ID-felter.

Rækkefølgen i forhold til GeoIP er ligegyldig. Koden både slår GeoIP fra for `rc_*`-events og fjerner en serverplacering, der allerede er sat.

### Tests til testpanelet

**A. Koblet event: beholdes.** `app_user_id`, `aliases`, transaktions-ID'er og `subscriber_attributes` skal være væk, og `product_id`, `revenue` og `cancel_reason` skal være der.

```json
{
  "event": "rc_cancellation_event",
  "distinct_id": "01993b7e-0000-7000-8000-000000000001",
  "properties": {
    "app_user_id": "11111111-2222-4333-8444-555555555555",
    "original_app_user_id": "11111111-2222-4333-8444-555555555555",
    "aliases": ["11111111-2222-4333-8444-555555555555"],
    "subscriber_attributes": { "$posthogUserId": "01993b7e-0000-7000-8000-000000000001" },
    "transaction_id": "1", "original_transaction_id": "1",
    "product_id": "wingr_monthly", "revenue": 0, "currency": "USD",
    "period_type": "NORMAL", "cancel_reason": "UNSUBSCRIBE",
    "rc_subscription_status": "cancelled", "store": "APP_STORE"
  }
}
```

**B. Uden kobling: kasseres.** Brug samme JSON, men sæt `distinct_id` til `11111111-2222-4333-8444-555555555555`. Resultatet skal være `null`.

**C. Appens eget event: uændret.**

```json
{
  "event": "reply_copied",
  "distinct_id": "01993b7e-0000-7000-8000-000000000001",
  "properties": { "tone": "playful", "flow": "pro", "$session_id": "s1" }
}
```

## 2. RevenueCat, trin for trin

**Project settings → Integrations → PostHog**

1. **API key:** produktionsprojektets token. **Region:** EU.
2. **Sandbox API key:** tokenet fra WiNGR Sandbox. Brug aldrig produktionens token her.
3. Udfyld **alle** navnene. Er et valgfrit navn tomt, sendes eventet ikke. Navnene skal begynde med `rc_`, ellers springer transformationen dem over.

| Event | Betydning | Valgfrit |
|---|---|---|
| `rc_trial_started_event` | Prøveperiode startet | |
| `rc_trial_converted_event` | Prøveperiode blev til betalt abonnement | |
| `rc_trial_cancelled_event` | Opsagt **under** prøveperioden | |
| `rc_initial_purchase_event` | Første betalte køb uden prøveperiode | |
| `rc_renewal_event` | Fornyelse | |
| `rc_cancellation_event` | Fornyelse slået fra, betalingsfejl eller refundering | |
| `rc_uncancellation_event` | Opsigelse fortrudt | Ja, udfyld |
| `rc_expiration_event` | Adgangen er slut | Ja, udfyld |
| `rc_billing_issue_event` | Betaling mislykkedes | Ja, udfyld |
| `rc_product_change_event` | Skift mellem uge og måned | Ja, udfyld |

`non_subscription_purchase` og `subscription_paused` (kun Google Play) er ikke relevante nu.

4. **Sales reporting:** vælg **brutto**, og lad det stå. RevenueCat sender kun ét beløb pr. event, og de dokumenterede events har intet felt med Apples andel. Netto kan beregnes i en insight-formel (`A * 0.85` eller `A * 0.7`, afhængigt af jeres sats). De præcise nettotal ligger i RevenueCat.
5. **Apps → iOS → Apple Server to Server notification settings:** tjek, at notifikationer er sat op for både Production og Sandbox. De gør opsigelser og udløb hurtigere, og refunderinger mere pålidelige.
6. Lad **Track new purchases from server-to-server notifications** være **slået fra**. Ellers kan RevenueCat behandle et køb, før appens ID er nået frem, og eventet sendes ikke igen.

### Opsigelse, refundering og udløb

| Spørgsmål | Filter |
|---|---|
| Brugeren slog fornyelse fra | `rc_cancellation_event` eller `rc_trial_cancelled_event`, `cancel_reason = UNSUBSCRIBE` |
| Betalingen fejlede | `cancel_reason = BILLING_ERROR` |
| Refundering | `cancel_reason = CUSTOMER_SUPPORT`. **Skal bekræftes på den første rigtige refundering** |
| Adgangen sluttede | `rc_expiration_event` |

RevenueCat dokumenterer ikke `expiration_reason` for PostHog. Brug `cancel_reason` fra den seneste opsigelse på samme profil. Kommer feltet alligevel med, beholder transformationen det.

## 3. Hvornår skal produktionen aktiveres?

Kun den nye appversion sender `$posthogUserId`. Indtil da har **ingen** `rc_*`-events et gyldigt ID.

| | Aktivér nu | Aktivér ved frigivelse (anbefalet) |
|---|---|---|
| `rc_*`-events indtil frigivelse | Kasseres alle og kan ikke hentes igen i PostHog | Bevares, men på separate profiler |
| Konto-ID i PostHog | Stopper nu | Fortsætter som i dag indtil frigivelse |
| Appens egne events | Påvirkes ikke | Påvirkes ikke |

Efter aktivering kasseres events fra kunder, der endnu ikke har åbnet den nye version. De findes stadig i RevenueCat, som derfor er kilden til det samlede antal køb og den samlede omsætning.

## 4. Sandbox-test

### Forberedelse

- Afsnit 1 (trin 1-5) og afsnit 2 er udført for WiNGR Sandbox, og transformationen er aktiv dér.
- Et Sandbox Apple-ID er logget ind på iPhonen.
- Appen bygges mod staging med testprojektets token. Det kræver ingen kodeændring:

```sh
POSTHOG_PROJECT_TOKEN=<sandbox-token> POSTHOG_HOST=https://eu.i.posthog.com npm run ios
```

Sæt de samme to variabler foran `npm start`, når Metro startes igen. I sandbox fornyes en uge på ca. 3 minutter og en måned på ca. 5. I TestFlight går der altid et døgn.

### Trin

| # | Gør | Forventet i WiNGR Sandbox |
|---|---|---|
| 1 | Slet appen, installér, gennemfør onboarding | `onboarding_started` og `onboarding_step_viewed` på én profil. Notér dens distinct ID |
| 2 | Åbn kunden i RevenueCat | `$posthogUserId` er samme ID, **før** der købes |
| 3 | Start prøveperiode eller køb | `rc_trial_started_event` eller `rc_initial_purchase_event` på samme profil, med `rc_environment = sandbox` |
| 4 | Åbn eventet | Ingen konto-ID, aliasser, transaktions-ID'er eller `$geoip_*` |
| 5 | Lav en generering, og kopiér et svar | `screenshot_analysis_completed` og `reply_copied` på samme profil |
| 6 | Vent på fornyelse | `rc_trial_converted_event` eller `rc_renewal_event` |
| 7 | **Luk appen helt.** Opsig i iOS' indstillinger for Sandbox-kontoen. Åbn ikke appen | `rc_cancellation_event` med `cancel_reason` på samme profil |
| 8 | Vent på udløb, stadig uden at åbne appen | `rc_expiration_event` på samme profil |
| 9 | Nyt køb. Slå Share Usage Data fra, vent 10 sekunder, luk appen og opsig | Attributten er tom i RevenueCat. Ingen nye events i PostHog, og transformationen viser `dropped` |
| 10 | Slå kontakten til igen | Samme distinct ID er tilbage i RevenueCat |
| 11 | Flytilstand: slå kontakten fra, luk appen, slå netværk til, åbn appen | Attributten tømmes, når appen åbnes |
| 12 | Flytilstand: åbn appen, og tryk på køb | Højst 2 sekunders ekstra ventetid og den normale købsfejl |
| 13 | Geninstallér | Nyt distinct ID hos samme RevenueCat-kunde. Nye events går til den nye profil |
| 14 | Slet kontoen under et aktivt abonnement | Attributten er tom på den gamle kunde. Senere fornyelser kasseres |
| 15 | Kør i PostHogs SQL-editor: `SELECT distinct_id, count(DISTINCT person_id) FROM events GROUP BY distinct_id HAVING count(DISTINCT person_id) > 1` | Ingen rækker: hvert distinct ID har præcis én person |
| 16 | Produktionsprojektet | Ingen af testens events findes her |

**Refundering** kan ikke testes i appen, fordi den ikke har en refunderingsfunktion. Tjek den første rigtige refundering.

**Før udgivelse** gennemgås onboarding, køb, gendannelse, Replies, Openers og kontosletning én gang i TestFlight. TestFlight-builds sender appens events til produktionsprojektet, mens deres testkøb går til WiNGR Sandbox.

## 5. Eksisterende brugere

| Bruger | Virkning |
|---|---|
| **1.0** | Har aldrig sendt til PostHog. Kobles fra første åbning efter opdatering. Ingen historik |
| **1.1** | Uændret, indtil de opdaterer |
| **Opdaterer fra 1.1** | Beholder distinct ID. Nye abonnementsevents lander sammen med tidligere adfærd |
| **Betalende kunder** | Skal åbne den nye version én gang. Tidligere `rc_*`-events bliver på den gamle profil |
| **Nye** | Kobles ved første åbning, før paywallen |
| **Geninstallation** | Nyt distinct ID. Tidligere adfærd bliver på den gamle profil |
| **Flere enheder** | Hver enhed har sit ID. Abonnementsevents følger den RevenueCat-kunde, der ejer købet |

Ingen profiler bliver slået sammen.

## 6. Pas på i analyserne

- **Aktive brugere og retention** skal bygges på appens events, for eksempel `Application Opened`. Med "alle events" tæller en automatisk fornyelse som aktivitet.
- **Totaler** hentes i RevenueCat. PostHog mangler brugere med opt-out og gamle appversioner.
- **Opsigelser** er `rc_trial_cancelled_event` **og** `rc_cancellation_event`.
- **Omsætning:** RevenueCat skriver, at `revenue` er i USD, men et af deres eksempler viser EUR. Tjek `currency` på et rigtigt event.
- **Funnels** virker på både anonyme og identificerede events. Brug "unique users": person-ID'et beregnes ud fra distinct ID, og der er ingen sammenlægninger.
- **Kohorter, lifecycle og filtre på personegenskaber** virker ikke for brugere uden personprofil, altså dem der aldrig har haft et abonnementsevent.
- **Hvor ofte mangler koblingen?** Lav en funnel i vilkårlig rækkefølge med 1 dags vindue: `onboarding_completed` (`method = purchase`) og `rc_trial_started_event` eller `rc_initial_purchase_event`. Dem, der mangler trin 2, blev ikke koblet.
- **Segmentering på abonnement:** brug en kohorte ("har udført `rc_cancellation_event`"). Appens events indeholder ikke selv abonnementsstatus.

## 7. Release blockers

- [ ] **Privatlivspolitik:** sætningen om, at analytics-ID'et ikke er knyttet til kontoen, er ikke længere rigtig. Beskriv, at RevenueCat får ID'et og sender abonnementsevents til PostHog.
- [ ] **App Store-label:** Device ID, Product Interaction, Performance Data og Coarse Location vurderes som "linked". Purchase History får også formålet Analytics.
- [ ] **Share Usage Data:** teksten "anonymous usage data" skal ændres.
- [ ] **Standardindstilling:** beslut, om analytics fortsat er slået til fra start (`ANALYTICS_ENABLED_BY_DEFAULT`).
- [ ] **Opt-out, server-side:** RevenueCat sender fortsat events til PostHog, som kasserer dem før lagring. Tidligere gemte events slettes ikke.
- [ ] **Opt-out, offline:** appens egne events stopper straks, men RevenueCat får først besked, når telefonen er online med appen åben. Slettes appen inden, fortsætter koblingen.
- [ ] **Sletning:** kontosletning fjerner koblingen, men sletter ikke den eksisterende PostHog-profil.
- [ ] Transformationen er testet i PostHogs testpanel og aktiveret i produktion ved frigivelse.
- [ ] Sandbox-testen er gennemført, især trin 2, 7, 8 og 9.
