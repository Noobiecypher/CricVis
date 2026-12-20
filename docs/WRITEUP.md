# Clear Air Window: writeup

## The problem

Every December, Delhi's air turns hazardous, and a college cricket captain has to decide each evening whether
the team practises tomorrow, when, and on which ground. The tools they have are AQI apps that show one number
per monitoring station. Some stations sit next to a ground; others are 8 km away and last reported hours ago.
Treating those numbers as equal is how a team ends up running fitness drills in 250 µg/m³ of PM2.5.

**Who it's for:** campus and club cricket captains (and coaches) across Delhi NCR, during the winter smog season.
**Why they'd use it this season:** it answers the actual question, "which ground, which two hours", in one line,
says how far to trust that answer, and emails them when a ground clears, so they don't have to keep checking.

## What it does

- **One-line answer.** "Best bet for practice: <ground>, tomorrow 2:30 to 4:30 pm", with what kind of session
  is sensible (skills only vs. full fitness work).
- **Grounds right now.** Every ground across Delhi, Noida, Gurugram, Ghaziabad and Faridabad gets an estimate,
  a confidence level and a range, plus each station's share of that estimate and when it last reported.
- **72-hour planner.** An hour-by-hour grid per ground, with the cleanest 2-hour practice window outlined.
- **Alerts.** "Email me when it clears": one email per improvement, per ground and threshold, with a stop link.
- **Accounts (optional).** Google or email sign-in; starred grounds and alert settings sync across devices.
- **Nearest grounds first.** Location stays in the browser and is never sent to the server.
- **Share to the team.** A planned session goes to WhatsApp with the details filled in.
- **Booking.** Each ground links to an official phone number or website.

## What's new in our approach

The idea comes from the event's list, so here is what we built beyond the brief:

1. **Near vs far, fresh vs stale.** Each reading is weighted by distance, `1 / (1 + (d / 2 km)²)`, and by age,
   `0.5 ^ (age / 90 min)`. A reading 2 km away counts half as much as one next door, and a reading loses half its
   weight every 90 minutes.
2. **Honest uncertainty.** Confidence grows with total evidence and falls when nearby stations disagree. The range
   widens as confidence drops (±12% at best, about ±70% at worst).
3. **Rank by the worst plausible case.** Grounds are ranked by the top of their range, not the best guess, so a
   ground with one stale, distant reading cannot win by luck.
4. **Forecast recalibrated every run.** The Copernicus CAMS forecast gets Delhi's daily rhythm right but badly
   underestimates the peaks. Each run fits `log(observed) = a + b·log(model)` against the nearest monitor's last
   48 hours, then nudges the current hour toward the live estimate (the nudge fades over about 6 hours).
5. **Weather-aware windows.** Hours with fog (visibility under 1 km), likely rain (60%+) or strong gusts
   (45 km/h+) are skipped. If nothing cleaner is left, the app falls back to air alone and says so.
6. **Festival fireworks.** CAMS models no firework emissions, so hours around Diwali, Gurpurab, Dussehra, New
   Year's Eve and Lohri are raised by a cautious factor.
7. **An accuracy record that doesn't mark its own homework.** Each hour, forecasts at lead times from 1 to 72 hours
   are saved and later compared with what a monitor within 3 km actually measured. Our own estimate is never used
   as the truth.
8. **Indian AQI.** Every PM2.5 value also shows CPCB's PM2.5 sub-index, labelled as hourly and PM2.5-only.

## How it's built

- **Frontend:** React 19 + Vite, Leaflet maps, a two-page site (landing page and planner), light and dark themes.
- **Scoring logic:** plain TypeScript in `shared/`, used by both the backend and the web app, with unit tests in
  `tests/` (35 tests across estimation, forecasting, accuracy, festivals and weather, sharing and the API).
- **Data:** OpenAQ v3 (reference-grade CPCB, DPCC, IMD and US Embassy monitors only), the Open-Meteo Air Quality
  API (CAMS forecast) and the Open-Meteo Forecast API (visibility, wind, rain chance, temperature).
- **Pipeline:** a scheduled job every 15 minutes pulls readings and forecasts, scores every ground, stores the
  latest status, 3 days of history, the accuracy record and the alert state, and sends alert emails.

## Where AWS fits

<!-- TODO: describe the AWS services used and how they appear in the demo video. -->

## AI tools used

Claude Code (Anthropic) as the AI coding assistant, with the ECC (Everything Claude Code) plugin collection. See [`CREDITS.md`](CREDITS.md).

## Run it

See the [README](../README.md#run-it). `npm test` runs the test suite; `npm run dev` with `?demo` shows sample data.
