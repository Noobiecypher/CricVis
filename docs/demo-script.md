# Demo video script (about 2 minutes 45 seconds)

The video must be under three minutes, and it must show AWS being used. Record your screen with Cmd+Shift+5.
Live numbers change every 15 minutes, so read the real figures off the screen.

## Before recording

1. In Terminal: `cd ~/Desktop/cricVis && npm run aws:local`, and wait for `Local: http://localhost:5173/`.
2. Open `http://localhost:5173/planner/` in the browser. Record this address, not the public website: this is the one
   that runs on the Lambda functions.
3. Open a second tab at `http://127.0.0.1:3000/status`, and open `aws/template.yaml` in an editor.

## 0:00 to 0:20. The problem

**Show:** the top of the planner.

**Say:** "It's December in Delhi. A college cricket captain has to decide whether to practise, when, and on which ground.
AQI apps show one number per station. Some stations are next to the ground. Others are eight kilometres away and last
reported hours ago."

## 0:20 to 0:45. The answer, first

**Show:** the "Best bet for practice" panel.

**Say:** "Clear Air Window answers in one line: which ground, and which two hours. It also says how far to trust that, and
what kind of session is safe. One tap sends it to the team on WhatsApp."

## 0:45 to 1:20. Built on AWS

**Show:** Terminal, where `Invoking index.handler (nodejs22.x)` and `"stations": 56` appear. Reload the planner so a new
`GET /status 200` line appears. Then show `aws/template.yaml`, and the `/status` tab.

**Say:** "The backend is two AWS Lambda functions and a DynamoDB table, defined in an AWS SAM template. They're running
on this computer with AWS SAM CLI, which uses Amazon's own Lambda image, and DynamoDB Local. The ingest function reads 56
government monitors and a forecast, scores 32 grounds and saves them. When I reload the page, you can see the API function
answer. The same template is written for the AWS cloud, where EventBridge would run it every 15 minutes."

## 1:20 to 1:55. The hard part: near or far, fresh or stale

**Show:** the list of grounds. Click one with **Solid data**, then one with **Patchy** or **Thin data**.

**Say:** "Every reading is weighted by distance and by age. A station two kilometres away counts half as much as one next
door, and a reading loses half its weight every 90 minutes. With less evidence the range gets wider, and we rank by the
top of the range. So a ground with one old, distant reading can't reach the top by luck."

## 1:55 to 2:20. Picking the time

**Show:** the 72-hour grid. Move over a few squares, then click one to plan a session.

**Say:** "Each square is one ground in one hour, for the next three days. The raw forecast often misses Delhi's smog, so
we correct it for each ground against what the nearest monitor measured."

## 2:20 to 2:35. Where the data came from

**Show:** the map and the list of when each station last reported.

**Say:** "Faded dots are stations that have gone quiet. The app shows when each one last reported, instead of hiding it."

## 2:35 to 2:45. Close

**Show:** click **हिन्दी** in the top bar.

**Say:** "And it all works in Hindi. Clear Air Window: a safer hour and a better ground, for any team in Delhi this winter."
