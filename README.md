# Clear Air Window

Helps a campus cricket captain in Delhi pick **when** and **where** to practise during winter smog.
It compares live PM2.5 readings around 16 university and club grounds, shows when every station
last reported, and emails the captain when a ground clears. Each ground links to an official
contact number or website for booking.

Built for AWS WinterHacks with EventBridge, Lambda, DynamoDB, SNS and Amplify.

## The hard part: near vs far, fresh vs stale

One ground has a monitor next door that reported ten minutes ago. Another's nearest monitor is
8 km away and last reported four hours ago. Treating those two numbers as equal is how a captain
ends up running fitness drills in 250 µg/m³.

For each ground, every station reading gets a weight:

| Factor | Formula | Effect |
|---|---|---|
| Distance | `1 / (1 + (d / 2 km)²)` | 1.0 next door, 0.5 at 2 km, 0.14 at 5 km |
| Freshness | `0.5 ^ (age / 90 min)` | halves every 90 minutes |

- **Estimate** is the weighted mean of readings, plus a weak prior from the CAMS forecast model, so
  a ground with no usable station still gets a (low-confidence) number.
- **Confidence** grows with total weight (how much evidence there is) and falls when nearby
  stations disagree.
- **Range** widens as confidence drops (±12% at best, about ±70% at worst).
- **Ranking uses the top of the range**, not the best guess. A ground with thin data can only win if
  it is clearly cleaner even in the worst plausible case.

For **timing**, the Copernicus CAMS forecast (via Open-Meteo) gets the daily rhythm right but
exaggerates the swing in Delhi. Each run fits `log(observed) = a + b·log(model)` against the
nearest monitor's last 48 hours, then nudges the current hour to match the live estimate (that
nudge fades over about 6 hours). The best practice window is the cleanest 2-hour block between
6 am and 6 pm IST, again penalised when the ground's data or the forecast fit is weak.

The forecast runs **72 hours** ahead. Three more things shape it:

- **Weather.** Open-Meteo's free weather forecast adds hourly visibility, wind, gusts, rain chance and
  temperature for each ground. The best window skips hours with fog (visibility under 1 km), rain
  likely (60% or more) or strong gusts (45 km/h or more); if every cleaner slot is ruled out, it falls
  back to air alone and says so. Each ground's weather comes from the forecast for its own spot (a
  ~5 km cell around the field) and is shown with the ground: now and per day of practice hours in the
  planner's ground details, and "Weather here now" on the landing page cards.
- **Festivals.** CAMS has no firework emissions, so for Diwali, Gurpurab, Dussehra, New Year's Eve and
  Lohri the affected hours are raised by a cautious factor (`shared/festivals.ts`, dates to update yearly).
- **Indian AQI.** Every PM2.5 value also shows CPCB's PM2.5 sub-index. It is hourly and PM2.5-only,
  so it can differ from the official 24-hour, multi-pollutant AQI.

A planned session can be sent to a team on WhatsApp (a `wa.me` link with the details filled in; the
player picks the chat and sends it).

All of this lives in [`shared/`](shared) as plain TypeScript with tests in [`tests/`](tests).

## Architecture

![Architecture](docs/architecture.svg)

```
EventBridge Scheduler (every 15 min)
        │
        ▼
  ingest Lambda ──► OpenAQ v3  (CPCB, DPCC, IMD, US Embassy monitors)
        │       └─► Open-Meteo (CAMS hourly PM2.5 forecast)
        ├─► DynamoDB  (ground scores, station readings, 3-day history, alert state)
        └─► SNS topic ──► captains' email (filtered per ground and threshold)

Amplify Hosting (React + Vite)
        │
        ▼
  api Lambda (Function URL)  GET /status  ·  POST /subscribe  ·  GET /config  ·  /me (signed in)
        │
  Cognito user pool  (player sign-in: email + password, emailed codes)
```

Everything is defined in code in [`amplify/backend.ts`](amplify/backend.ts) (Amplify Gen 2 + CDK).

### Accounts and "nearest grounds first"

- **Sign in** (top right on both pages) uses an Amazon Cognito user pool defined in [`amplify/auth/resource.ts`](amplify/auth/resource.ts): **Continue with Google** (through Cognito's hosted sign-in; the Google OAuth client id and secret are sandbox secrets), or email and password, a 6-digit emailed code to confirm a new account, and **Forgot password?** emails a one-time code, checks it, then lets the player choose a new password. Passwords need 8+ characters with a letter and a number. The sign-in code ([`src/site/auth.ts`](src/site/auth.ts)) loads only when someone opens the box or already has a session, so the pages stay light.
- **Nearest grounds first.** Right after signing in, the browser asks for the player's location; the landing page's ground carousel then opens on the closest grounds with "2.5 km away" on each, and the planner sorts its list and 72-hour grid by distance, picks the best bet among grounds within 10 km and zooms the map to the player. The **📍 Near me** button on the planner does the same without an account. The location stays in the browser and is never sent to the server.
- **Signed in, players can also** star grounds (☆ on each ground in the planner list and the landing cards; starred grounds are pinned to the top of the list, the 72-hour grid and the carousel) and manage their alert emails (**Your alert emails**: see each alert, change its grounds or level, or turn it off). Both are stored per account (`USER#<id>` in DynamoDB, and the SNS subscriptions for the account's verified email), so they follow the player to every device. The API checks the Cognito ID token on every `/me` call and only touches subscriptions for that player's own email.
- Everything still works without an account.

## Data sources

- **OpenAQ v3**: live readings from reference-grade monitors only (`isMonitor`). Free API key at
  [explore.openaq.org](https://explore.openaq.org/register).
- **Open-Meteo Air Quality API**: CAMS global forecast, no key needed.
- **Open-Meteo Forecast API**: visibility, wind, rain chance and temperature, no key needed.
- PM2.5 bands follow India's National AQI (CPCB).

## Run it

Requirements: Node 20+, an AWS account, an OpenAQ API key.

```bash
npm install
npm test                       # scoring, calibration and alert tests
cp .env.example .env           # add your OpenAQ key
npm run pipeline:local         # run the real pipeline without AWS, writes public/sample-status.json
npm run dev                    # open http://localhost:5173/?demo to see that sample
```

### Deploy to your AWS account

1. Push this repo to GitHub.
2. In the AWS console, open **Amplify > Create new app > GitHub**, pick this repo and branch.
   Amplify detects `amplify.yml` and deploys the backend and the site together.
3. In the Amplify app, go to **Hosting > Secrets** and add `OPENAQ_API_KEY`.
   Redeploy once so the ingest Lambda picks it up.
4. The first data appears within 15 minutes (or invoke the `ingest` Lambda once from the console).

For a personal cloud sandbox instead: `npx ampx sandbox secret set OPENAQ_API_KEY`, then
`npx ampx sandbox`, then `node scripts/write-config.mjs && npm run dev`.

## Project layout

```
amplify/            backend (Amplify Gen 2): Lambdas, DynamoDB, SNS, schedule
  functions/ingest  scheduled data pull, scoring and alerts
  functions/api     dashboard API and alert sign-up
  lib/              OpenAQ, Open-Meteo and DynamoDB clients
shared/             scoring logic shared by Lambdas and the web app
src/                React dashboard
tests/              unit tests
docs/               architecture diagram and demo video script
```

To add a ground, append it to `GROUNDS` in [`shared/grounds.ts`](shared/grounds.ts) with its
coordinates. Coordinates there are approximate ground centres.
