# Clear Air Window: writeup

Pick a cleaner time and ground for cricket practice in Delhi's winter smog.

- **Live site:** https://noobiecypher.github.io/CricVis/
- **Code:** https://github.com/Noobiecypher/CricVis

## The problem

Every December, Delhi's air turns hazardous, and a college cricket captain has to decide each evening whether the team
practises tomorrow, when, and on which ground. AQI apps show one number per monitoring station. Some stations sit next to
a ground; others are 8 km away and last reported hours ago. Treating those numbers as equal is how a team ends up running
fitness drills in 250 µg/m³ of PM2.5.

**Who it's for:** campus and club cricket captains and coaches across Delhi NCR.

**Why this season:** smog is at its worst in the same months that teams train. The app answers the question they actually
have, which ground and which two hours, and says how far to trust the answer.

## What it does

- **One answer first:** the best ground and two-hour window, and what kind of session is sensible in that air.
- **32 grounds right now:** for each one an estimate, a likely range, how solid the data is, and when every station behind
  it last reported.
- **The next 72 hours:** an hour-by-hour grid for every ground. Hours with fog, likely rain or strong gusts are skipped.
- **For the whole team:** send a plan on WhatsApp, see the nearest metro station, and use the site in English or Hindi.
- **On the public site:** optional sign-in to star grounds, and an email when a ground clears.

## The hard part: near or far, fresh or stale

The idea comes from the event's list. This is how we handled its hard part:

1. **Weigh every reading.** A station 2 km away counts half as much as one next door, and a reading loses half its weight
   every 90 minutes.
2. **Admit uncertainty.** Less evidence, or stations that disagree, gives a wider range: about ±12% at best and ±70% at worst.
3. **Rank by the worst plausible case.** Grounds are ranked by the top of their range, so one old, distant reading cannot
   win by luck.
4. **Correct the forecast.** The Copernicus CAMS forecast gets the rhythm of a Delhi day right but exaggerates its swing. On
   every run, each ground's forecast is refitted to the nearest monitor's last two days and nudged towards the live estimate.
5. **Check ourselves.** Every hour, past forecasts are compared with what a monitor within 3 km then measured. In the first
   day of checks (20 December, 1,178 forecast hours at 21 grounds), our average miss was 46 µg/m³ for the next 6 hours
   against 71 for the raw forecast, and 29 against 72 for 6 to 24 hours ahead. It is early data, and the site keeps the
   score updated.

## The build

- **Website:** React 19, Vite and Leaflet, with light and dark themes.
- **Scoring:** plain TypeScript in `shared/`, used by the backend and the website, with 38 automated tests in the project.
- **Data:** OpenAQ (CPCB, DPCC, IMD and US Embassy monitors) and Open-Meteo (air-quality and weather forecasts).

## Where AWS fits

The backend shown in our demo video is built with **AWS SAM**, **AWS Lambda** and **Amazon DynamoDB**, defined in
[`aws/template.yaml`](../aws/template.yaml):

- The **`ingest` Lambda** runs every 15 minutes. It reads the monitors and forecasts, scores every ground and saves the result.
- **DynamoDB** holds the latest scores, three days of history and the accuracy record.
- The **`api` Lambda**, behind an HTTP API, serves the scores to the website.

It runs on one computer with no AWS account: AWS SAM CLI runs both functions in Amazon's Lambda container image, and
DynamoDB Local stores the data. `npm run aws:local` starts everything. The same template describes the cloud version, where
EventBridge Scheduler starts `ingest`; locally, a loop in the start script does that.

**What runs where.** We first deployed the project on AWS, with Lambda, DynamoDB, EventBridge, SNS, Cognito and Amplify.
During the event that AWS account was closed pending review, so the AWS backend now runs locally. The public site runs on
GitHub Pages and Supabase with the same scoring code. Sign-in and alert emails work only there, not in the local AWS version.

## AI tools used

- **Claude Code** (Anthropic): helped write, test and review the code, translate the site into Hindi, and draft the
  documentation, including this writeup.
- **ECC (Everything Claude Code)**: a collection of add-ons for Claude Code.

## Credits and licence

Our code is under the [MIT licence](../LICENSE). Data, maps, fonts and libraries are credited in [`CREDITS.md`](CREDITS.md).
To run the project, see the [README](../README.md#run-it).
