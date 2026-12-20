# Demo video script (about 2 minutes 40 seconds)

The video must be under three minutes and must show AWS being used. Live numbers change every 15 minutes, so read the
figures in [brackets] off your screen.

## Have these open before recording

1. **Terminal**, running `cd ~/Desktop/cricVis && npm run aws:local`. Wait for `Local: http://localhost:5173/`.
2. **Chrome, tab 1:** `http://localhost:5173/planner/`. Record this address, not the public website: this one runs on the
   Lambda functions.
3. **Chrome, tab 2:** `http://127.0.0.1:3000/status`.
4. **VS Code**, with `aws/template.yaml` and `shared/estimate.ts` open. Never open `.env` while recording: it holds a
   private key.

## 1. The problem (0:00 to 0:18)

**Show:** Chrome tab 1, top of the planner. Keep still.

**Say:** "It's winter in Delhi. A college cricket captain has to decide if the team practises tomorrow, when, and on which
ground. Air quality apps show one number per station. But some stations are next to the ground, and others are kilometres
away and haven't reported for hours."

## 2. The answer (0:18 to 0:38)

**Show:** the "Best bet for practice" panel. Move the mouse over the ground, then the time, then the WhatsApp button.

**Say:** "Clear Air Window answers in one line. Right now it says [Tau Devi Lal Cricket Stadium], [Tuesday, 2:30 to 4:30].
It says how far to trust that, and what kind of practice is sensible. One tap sends the plan to the team on WhatsApp."

## 3. Built on AWS (0:38 to 1:15)

**Show, in this order:**

1. VS Code, `aws/template.yaml`: point at `IngestFunction`, `ApiFunction` and `Table`.
2. Terminal: point at `Invoking index.handler (nodejs22.x)` and `{"stations": 56, "alerts": 0}`.
3. Put Terminal beside Chrome and reload the planner, so a new `GET /status HTTP/1.1" 200` line appears.
4. Chrome tab 2, for two seconds.

**Say:** "The backend is built on AWS: two Lambda functions and a DynamoDB table, defined in this AWS SAM template. They run on
my computer with AWS SAM CLI, in Amazon's own Lambda image, with DynamoDB Local. This is the ingest function, reading [56] air
monitors and the forecast, then scoring 32 grounds. Now I reload the page, and here the second Lambda function answers it, with
data from DynamoDB."

## 4. The hard part: near or far, fresh or stale (1:15 to 1:55)

**Show, in this order:**

1. VS Code, `shared/estimate.ts`: the comment at the top, lines 6 to 9.
2. Chrome tab 1, **Grounds**: find Sir Chhotu Ram Stadium, which usually has **Thin data**. Just above it in the list, click a
   ground with **Solid data** and a higher PM2.5 number, such as IIIT Delhi Ground, and show its station table.
3. Click Sir Chhotu Ram Stadium.

**Say:** "Every reading is weighted by distance and age. A station two kilometres away counts half as much as one next door, and
a reading loses half its weight every 90 minutes. Compare these two. [Sir Chhotu Ram Stadium] shows cleaner air than [IIIT
Delhi], but its data is thin, so its range is much wider. We rank by the worst likely case, so it comes lower. Weak data can't win
by luck."

**If no pair fits when you record,** replace the middle with: "This ground has solid data, so its range is narrow. This one has
thin data, so its range is much wider. We rank by the worst likely case."

## 5. Picking the time (1:55 to 2:15)

**Show:** **72 hours**. Move slowly over a few squares, then click one so "Planned" appears.

**Say:** "This grid shows every ground for the next 72 hours. We correct the forecast for each ground against real monitor
readings, and skip hours with fog, rain or strong gusts. I click an hour, and the session is planned."

## 6. Where the data came from (2:15 to 2:27)

**Show:** **Map**, then the list beside it, "When each station last reported".

**Say:** "The map shows every station, and the list shows when each one last reported. Nothing old is hidden."

## 7. Close (2:27 to 2:40)

**Show:** click **हिन्दी** in the top bar, then scroll to the top.

**Say:** "And it all works in Hindi too. Clear Air Window: a better hour and a better ground, for any team in Delhi this
winter."
