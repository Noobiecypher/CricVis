#!/usr/bin/env bash
# Sets up or updates the Supabase side: tables, sign-in settings, secrets, functions and the 15-minute job.
#   npm run supabase:deploy -- <project-ref>      (the part before .supabase.co)
# Needs `npx supabase login` once, and supabase/.env filled in (see supabase/.env.example).
set -euo pipefail
cd "$(dirname "$0")/.."
REF="${1:?Give the project ref, e.g. npm run supabase:deploy -- abcdefghijklmnopqrst}"
[[ "$REF" =~ ^[a-z]{20}$ ]] || { echo "That doesn't look like a project ref"; exit 1; }
SB="npx --yes supabase@3.7.0"
[ -f supabase/.env ] || { echo "supabase/.env is missing"; exit 1; }
for k in OPENAQ_API_KEY GMAIL_USER GMAIL_APP_PASSWORD GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET; do
  grep -qE "^$k=.+" supabase/.env || { echo "supabase/.env has no $k"; exit 1; }
done

node scripts/build-functions.mjs
$SB link --project-ref "$REF"
$SB db push --yes
$SB secrets set --project-ref "$REF" --env-file supabase/.env
$SB functions deploy api ingest --project-ref "$REF" --use-api
$SB config push --yes
$SB db query --remote "insert into public.kv (pk, sk, data) values ('META', 'projectUrl', to_jsonb('https://$REF.supabase.co'::text)) on conflict (pk, sk) do update set data = excluded.data"
$SB db query --remote "select public.run_ingest()"
echo "Done. First data in about a minute: https://$REF.supabase.co/functions/v1/api/status"
