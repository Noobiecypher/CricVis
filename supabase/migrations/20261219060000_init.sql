-- Clear Air Window on Supabase.
-- Both tables are private: row level security is on with no policies, so only the server functions
-- (which use the secret service key) can read or write them. The site only ever talks to the "api" function.

create table public.kv (
  pk text not null,
  sk text not null,
  data jsonb not null,
  expires_at timestamptz,
  primary key (pk, sk)
);
comment on table public.kv is 'Run data. See supabase/src/store.ts for the keys.';
create index kv_expires on public.kv (expires_at) where expires_at is not null;
alter table public.kv enable row level security;

create table public.alert_subs (
  id uuid primary key default gen_random_uuid(),
  token uuid not null unique default gen_random_uuid(), -- in the confirm and stop links of the emails
  email text not null,
  ground_ids text[] not null check (cardinality(ground_ids) > 0),
  max_pm25 int not null check (max_pm25 between 15 and 250),
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);
create index alert_subs_email on public.alert_subs (email);
alter table public.alert_subs enable row level security;

revoke all on public.kv, public.alert_subs from anon, authenticated;
grant select, insert, update, delete on public.kv, public.alert_subs to service_role;

-- The scheduled job proves itself to the "ingest" function with this random key, made here and never shown.
insert into public.kv (pk, sk, data)
values ('META', 'cronKey', to_jsonb(encode(extensions.gen_random_bytes(24), 'hex')));

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Calls the ingest function. The project address is saved once, after the first deploy (npm run supabase:deploy).
create function public.run_ingest() returns void
language plpgsql security definer set search_path = '' as $$
declare
  url text := (select data #>> '{}' from public.kv where pk = 'META' and sk = 'projectUrl');
  key text := (select data #>> '{}' from public.kv where pk = 'META' and sk = 'cronKey');
begin
  if url is null then return; end if;
  perform net.http_post(
    url := url || '/functions/v1/ingest',
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-key', key),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
end $$;
revoke all on function public.run_ingest() from public, anon, authenticated;

select cron.schedule('ingest', '*/15 * * * *', 'select public.run_ingest()');
select cron.schedule('tidy', '20 * * * *', $$
  delete from public.kv where expires_at < now();
  delete from public.alert_subs where confirmed_at is null and created_at < now() - interval '3 days';
  delete from cron.job_run_details where end_time < now() - interval '3 days';
$$);
