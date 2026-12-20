#!/usr/bin/env bash
# Runs the AWS backend on this computer: Lambda functions in AWS SAM, data in DynamoDB Local. No AWS account needed.
#   npm run aws:local     starts everything, then the website at http://localhost:5173/planner/
# Needs: AWS SAM CLI, Docker (or Colima), and OPENAQ_API_KEY in .env
set -euo pipefail
cd "$(dirname "$0")/.."
[ -z "${DOCKER_HOST:-}" ] && [ -S "$HOME/.colima/default/docker.sock" ] && export DOCKER_HOST="unix://$HOME/.colima/default/docker.sock"
docker info >/dev/null 2>&1 || { echo "Docker isn't running. Start it first (with Colima: colima start)."; exit 1; }

NET=cricvis-aws DB=cricvis-dynamodb
# DynamoDB Local accepts any credentials; these are placeholders, so no real AWS account is ever contacted.
export AWS_ACCESS_KEY_ID=local AWS_SECRET_ACCESS_KEY=local AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 SAM_CLI_TELEMETRY=0
unset AWS_PROFILE AWS_SESSION_TOKEN

# SAM gets the key and the local database address from a private file, so the key never appears in the list of running commands.
ENV_FILE=$(mktemp); PIDS=()
cleanup() { trap - EXIT INT TERM; rm -f "$ENV_FILE"; for p in "${PIDS[@]:-}"; do [ -n "$p" ] && kill "$p" 2>/dev/null || true; done; sleep 2
  # Lambda containers SAM may have left running, then the database (its data is kept).
  docker ps -q --filter "network=$NET" | xargs docker stop -t 2 >/dev/null 2>&1 || true; }
trap cleanup EXIT; trap 'exit 0' INT TERM
node -e '
  const key = (require("fs").readFileSync(".env", "utf8").match(/^OPENAQ_API_KEY=(.+)$/m) || [])[1];
  if (!key) { console.error("OPENAQ_API_KEY is missing from .env"); process.exit(1); }
  const local = { AWS_ENDPOINT_URL_DYNAMODB: "http://" + process.argv[1] + ":8000", TABLE_NAME: "Table", ALERT_TOPIC_ARN: "" };
  process.stdout.write(JSON.stringify({ ApiFunction: local, IngestFunction: { ...local, OPENAQ_API_KEY: key.trim() } }));' "$DB" > "$ENV_FILE"

node scripts/build-aws.mjs
docker network inspect "$NET" >/dev/null 2>&1 || docker network create "$NET" >/dev/null
if docker container inspect "$DB" >/dev/null 2>&1; then docker start "$DB" >/dev/null
else docker run -d --name "$DB" --network "$NET" -p 127.0.0.1:8000:8000 -v cricvis-dynamodb:/data -u root amazon/dynamodb-local \
  -jar DynamoDBLocal.jar -sharedDb -dbPath /data >/dev/null; fi
db() { aws dynamodb --endpoint-url http://127.0.0.1:8000 "$@"; }
for _ in $(seq 30); do db list-tables >/dev/null 2>&1 && break; sleep 1; done
db describe-table --table-name Table >/dev/null 2>&1 || db create-table --table-name Table --billing-mode PAY_PER_REQUEST \
  --attribute-definitions AttributeName=pk,AttributeType=S AttributeName=sk,AttributeType=S \
  --key-schema AttributeName=pk,KeyType=HASH AttributeName=sk,KeyType=RANGE >/dev/null
echo "DynamoDB Local is ready"

SAM=(--template aws/template.yaml --docker-network "$NET" --env-vars "$ENV_FILE")
ingest() { sam local invoke IngestFunction "${SAM[@]}" --no-event; }
echo "Running the ingest Lambda (live readings and forecasts for every ground)…"
ingest; echo

# In the cloud EventBridge starts ingest every 15 minutes. SAM has no scheduler, so this loop stands in for it.
( while sleep 900; do ingest || true; done ) & PIDS+=($!)
sam local start-api "${SAM[@]}" --port 3000 --warm-containers EAGER & PIDS+=($!)
for _ in $(seq 90); do curl -sf -o /dev/null http://127.0.0.1:3000/status && break; sleep 1; done
[ "${1:-}" = "--backend-only" ] && { echo "Backend: http://127.0.0.1:3000/status"; wait; }
VITE_API_URL=http://127.0.0.1:3000 node_modules/.bin/vite --port 5173 --strictPort & PIDS+=($!)
wait
