# Demo video script (about 3 minutes)

Record the deployed site full-screen at 1280 px wide. Do a dry run first. Live numbers change
every 15 minutes, so read the real figures off the screen rather than the examples below.

## 0:00 to 0:20. The problem

**Show:** a smoggy Delhi photo or the AQI news headline, then the app's top section.

**Say:** "It's December in Delhi. I'm the captain of a college cricket team, and every evening
I have to decide whether we practise tomorrow, when, and on which ground. The only data I
have are AQI apps that show one number per station. Some of those stations are next to our
ground. Others are eight kilometres away and last reported three hours ago."

## 0:20 to 0:50. The answer, first

**Show:** the big headline ("Best bet for practice: <ground>, tomorrow 2:30 to 4:30 pm") and
the paragraph under it.

**Say:** "Clear Air Window answers that in one line: which ground and which two hours. It also
says how far to trust that, and what kind of session is safe, so not just 'go' but 'skills
only, no fitness work'."

## 0:50 to 1:30. The hard part: near vs far, fresh vs stale

**Show:** scroll to "Grounds right now". Click a ground with **Solid data**, then one with
**Patchy** or **Thin data** (NIT Delhi, MAIT or IP University are usually good examples).
Point at the grey range bar and the station table.

**Say:** "Every station reading is weighted by distance and by age. A station two kilometres
away counts half as much as one next door, and a reading loses half its weight every 90
minutes. You can see each station's share right here. The less evidence we have, the wider
this range gets, and we rank by the top of the range. A ground with only an old, distant
reading can't sneak to the top by luck. It has to be clearly cleaner even in the worst case."

## 1:30 to 2:00. When each station last reported

**Show:** the map (faded dots are stale stations) and the "When each station last reported"
list. Click a ground so the list sorts by distance.

**Say:** "The brief asked us to show when each station last reported. Faded dots on the map are
stations that have gone quiet, and this list sorts them by distance from the ground I picked.
Government data in Delhi usually arrives two to three hours late, and the app is honest about
that."

## 2:00 to 2:25. Picking the time

**Show:** "The next 36 hours" grid, with the outlined pick.

**Say:** "For timing we use the Copernicus CAMS forecast. On its own it badly underestimates
Delhi afternoons: it predicted 31 when monitors read 120. So every run, each ground's forecast
is recalibrated against its nearest monitor's last 48 hours. The outlined block is the
cleanest two hours inside practice time."

## 2:25 to 2:45. Alerts

**Show:** fill in the "Email me when it clears" form, then the AWS confirmation email, then
(if you have one) a real alert email.

**Say:** "I don't want to keep checking, so I subscribe. SNS emails me when one of my grounds
drops to my threshold during practice hours, and only once per improvement."

## 2:45 to 3:00. How it's built

**Show:** `docs/architecture.svg`.

**Say:** "EventBridge Scheduler runs a Lambda every 15 minutes. It pulls 47 government monitors
from OpenAQ and the CAMS forecast, scores 16 grounds, stores everything in DynamoDB, and
publishes alerts through SNS. The dashboard is on Amplify Hosting, and one Amplify deploy
creates the whole stack from code."

## Before recording

- Let the app run for at least a few hours so the history and alert state are real.
- Subscribe your own email early so you have a real alert to show.
- If the air is uniformly terrible that day, say so: "Today nothing is clean, and the app says
  skip practice." That's an honest result, and it still shows the reasoning.
