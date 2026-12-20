# Submission writeup

**Problem.** In a Delhi winter, a college cricket captain has to choose a time and a ground for practice in heavy smog. AQI
apps show station numbers, but not whether a reading is close enough or recent enough to trust for a given ground.

**What it does.** Clear Air Window compares 32 grounds across Delhi NCR and recommends one ground and one two-hour window.
It shows a 72-hour grid for every ground, how strong the evidence is, when each station last reported, and what kind of
practice is sensible at that level. A plan can be sent to the team on WhatsApp.
The whole site works in English and Hindi.

**The hard part.** Readings are weighted by distance and age. Less evidence gives a wider range, and grounds are ranked by the
top of that range, so an old or distant reading cannot win by luck. The forecast is corrected for each ground against the
nearest monitor's recent readings.

**Where AWS fits.** The backend is two AWS Lambda functions and a DynamoDB table, defined in an AWS SAM template
(`aws/template.yaml`). The `ingest` function collects live readings and forecasts, scores every ground and stores the
result. The `api` function serves it to the website. The demo video shows this running on one computer with AWS SAM CLI and
DynamoDB Local, using Amazon's Lambda container image.

**What runs where.** The project was first deployed on AWS (Lambda, DynamoDB, EventBridge, SNS, Cognito and Amplify). During
the event that AWS account was closed pending review, so the AWS backend now runs locally. The public website at
https://noobiecypher.github.io/CricVis/ runs on GitHub Pages and Supabase, with the same scoring code.

**Data.** OpenAQ (CPCB, DPCC, IMD and US Embassy monitors), Open-Meteo and OpenStreetMap.

**AI tools used.** Claude Code, for writing and testing code and for drafting this text. <!-- Add any others you used. -->

**Code.** https://github.com/Noobiecypher/CricVis
