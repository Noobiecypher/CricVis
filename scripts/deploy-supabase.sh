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
has() { grep -qE "^$1=.+" supabase/.env; }
has OPENAQ_API_KEY || { echo "supabase/.env has no OPENAQ_API_KEY"; exit 1; }
# Live data needs only the OpenAQ key. Sign-in and emails are switched on once the other four are filled in.
SIGNIN=yes
for k in GMAIL_USER GMAIL_APP_PASSWORD GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET; do has "$k" || { SIGNIN=no; echo "supabase/.env has no $k yet"; }; done
FILLED="$(mktemp)"; trap 'rm -f "$FILLED"' EXIT
# Google shows app passwords with spaces; none of these values should contain any.
grep -E '^[A-Z_]+=.+' supabase/.env | tr -d ' \r' > "$FILLED"
set -a; . "$FILLED"; set +a  # config push reads env(…) from here

node scripts/build-functions.mjs
$SB link --project-ref "$REF"
$SB db push --remote --yes
$SB secrets set --remote="$REF" --yes --env-file "$FILLED"
$SB functions deploy api ingest --remote="$REF" --use-api --yes
if [ "$SIGNIN" = yes ]; then $SB config push --yes; else echo "Skipping sign-in and email settings for now"; fi
$SB db query --remote --yes "insert into public.kv (pk, sk, data) values ('META', 'projectUrl', to_jsonb('https://$REF.supabase.co'::text)) on conflict (pk, sk) do update set data = excluded.data"
$SB db query --remote --yes "select public.run_ingest()"
echo "Done. First data in about a minute: https://$REF.supabase.co/functions/v1/api/status"
