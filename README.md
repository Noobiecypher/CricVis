# Clear Air Window

Helps a campus cricket captain in Delhi pick **when** and **where** to practise during winter smog.
It compares live PM2.5 readings around 32 university and club grounds, shows when every station
last reported, and emails the captain when a ground clears. Each ground links to an official
contact number or website for booking.

Built for AWS WinterHacks. The backend is two **AWS Lambda** functions and a **DynamoDB** table, defined in an
[AWS SAM template](aws/template.yaml). It runs on one computer with **AWS SAM CLI** and **DynamoDB Local**, with no AWS
account: `npm run aws:local` ([how](#run-the-aws-backend)).

The [public website](https://noobiecypher.github.io/CricVis/) shows the same planner but is hosted on GitHub Pages with a
Supabase backend, because the AWS account it was first deployed to was closed pending review. Both backends share the
scoring code in [`shared/`](shared) and the data clients in [`amplify/lib`](amplify/lib).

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

### AWS backend

```
every 15 min (EventBridge Scheduler in the cloud, a loop in scripts/aws-local.sh locally)
        │
        ▼
  ingest Lambda ──► OpenAQ v3  (CPCB, DPCC, IMD, US Embassy monitors)
        │       └─► Open-Meteo (CAMS hourly PM2.5 forecast, weather)
        ▼
  DynamoDB  (latest status, 3-day history, forecast accuracy)
        ▲
        │
  api Lambda  ◄── HTTP API: GET /status ◄── React + Vite website
```

AWS SAM CLI runs both functions in Amazon's own Lambda container image. Locally there are no accounts and no alert emails:
those used Cognito and SNS, which SAM doesn't run. The public website has both, through Supabase.

### Public website

```
Supabase cron (every 15 min)
        │
        ▼
  ingest function ──► OpenAQ v3  (CPCB, DPCC, IMD, US Embassy monitors)
        │         └─► Open-Meteo (CAMS hourly PM2.5 forecast, weather)
        ├─► Postgres  (latest status, 3-day history, forecast accuracy, alert state)
        └─► Gmail     (alert emails, per ground and threshold)

GitHub Pages (React + Vite)
        │
        ▼
  api function  GET /status · GET /config · POST /subscribe · POST /alerts/confirm|stop · /me (signed in)
        │
  Supabase Auth  (Google, or email + password with emailed codes)
```

The tables and the schedule are in [`supabase/migrations`](supabase/migrations), the functions in
[`supabase/src`](supabase/src) and the sign-in settings in [`supabase/config.jsonc`](supabase/config.jsonc).
The tables are closed to browsers; the site only talks to the `api` function. [`docs/architecture.svg`](docs/architecture.svg)
shows the first version, deployed on AWS.

### English and Hindi

The whole site is in English and Hindi, with a switch in the top bar; a link with `?lang=hi` opens in Hindi. The English in
the code is the key (`t('Near me')`), and `src/i18n/hi.ts` holds the Hindi, downloaded only when it is chosen.
`tests/i18n.test.ts` fails if any text has no Hindi. Station and metro names, and alert emails, stay in English.

### Accounts and "nearest grounds first"

- **Sign in** (top right on both pages) uses Supabase Auth: **Continue with Google**, or email and password, a 6-digit emailed code to confirm a new account, and **Forgot password?** emails a one-time code, checks it, then lets the player choose a new password. Passwords need 8+ characters with a letter and a number. The sign-in code ([`src/site/auth.ts`](src/site/auth.ts)) loads only when someone opens the box or already has a session, so the pages stay light.
- **Nearest grounds first.** Right after signing in, the browser asks for the player's location; the landing page's ground carousel then opens on the closest grounds with "2.5 km away" on each, and the planner sorts its list and 72-hour grid by distance, picks the best bet among grounds within 10 km and zooms the map to the player. The **📍 Near me** button on the planner does the same without an account. The location stays in the browser and is never sent to the server.
- **Signed in, players can also** star grounds (☆ on each ground in the planner list and the landing cards; starred grounds are pinned to the top of the list, the 72-hour grid and the carousel) and manage their alert emails (**Your alert emails**: see each alert, change its grounds or level, or turn it off). Both are stored on the server, so they follow the player to every device. The API checks the player's token on every `/me` call and only touches alerts for that player's own email.
- Everything still works without an account. Signed out, an alert sign-up has to be confirmed from a link in an email, and every alert email has a link to stop it.

## Data sources

- **OpenAQ v3**: live readings from reference-grade monitors only (`isMonitor`). Free API key at
  [explore.openaq.org](https://explore.openaq.org/register).
- **Open-Meteo Air Quality API**: CAMS global forecast, no key needed.
- **Open-Meteo Forecast API**: visibility, wind, rain chance and temperature, no key needed.
- PM2.5 bands follow India's National AQI (CPCB).

## Run it

Requirements: Node 20+ and an OpenAQ API key.

```bash
npm install
npm test                       # scoring, calibration and alert tests
cp .env.example .env           # add your OpenAQ key
npm run pipeline:local         # run the real pipeline on this machine, writes public/sample-status.json
npm run dev                    # open http://localhost:5173/?demo to see that sample
```

### Run the AWS backend

Also needs [AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html),
the AWS CLI and Docker (or Colima). It needs no AWS account.

```bash
npm run aws:local              # then open http://localhost:5173/planner/
```

This builds the Lambda functions, starts DynamoDB Local, runs `ingest` for live data, serves the `api` function on
port 3000 and starts the website. Ctrl+C stops all of it and keeps the data.

### Deploy the public website

1. Create a free project at [supabase.com](https://supabase.com) and run `npx supabase login` once.
2. Copy `supabase/.env.example` to `supabase/.env` and fill it in: the OpenAQ key, a Gmail address with an
   [app password](https://myaccount.google.com/apppasswords), and a Google OAuth client. The client's authorised
   redirect URI is `https://<project-ref>.supabase.co/auth/v1/callback`.
3. `npm run supabase:deploy -- <project-ref>` sets up the tables, sign-in, secrets, functions and the 15-minute job.
   Run it again after changing anything in `supabase/`, `shared/` or `amplify/lib/`.
   Google's own sign-in button (which names this site instead of `<project-ref>.supabase.co`) is switched on with
   `npx supabase secrets set GOOGLE_BUTTON=on`, after adding the site's address to the OAuth client's authorised
   JavaScript origins.
4. On GitHub, set the repository variable `VITE_API_URL` to `https://<project-ref>.supabase.co/functions/v1/api`.
   Every push to `main` then publishes the site ([`pages.yml`](.github/workflows/pages.yml)). Without the variable
   the site shows sample data.

## Project layout

```
supabase/           public website's backend: tables, schedule, sign-in settings
  src/              the api and ingest functions (bundled by scripts/build-functions.mjs)
aws/                AWS SAM template for the Lambda functions and DynamoDB table
amplify/            the Lambda functions' code; amplify/lib holds the OpenAQ and Open-Meteo clients both backends use
shared/             scoring logic shared by the functions and the web app
src/                React dashboard
tests/              unit tests
docs/               architecture diagram and demo video script
```

To add a ground, append it to `GROUNDS` in [`shared/grounds.ts`](shared/grounds.ts) with its
coordinates. Coordinates there are approximate ground centres.

## Writeup, credits and licence

- Hackathon writeup (problem, approach, build): [`docs/WRITEUP.md`](docs/WRITEUP.md)
- Data sources, libraries and AI tools used: [`docs/CREDITS.md`](docs/CREDITS.md)
- Licence: [MIT](LICENSE)
