import { env, send, site, store } from './env.js';
import { ingest } from './ingest.js';

declare const Deno: { serve(h: (r: Request) => Promise<Response>): void };
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

// The database's scheduled job calls this every 15 minutes. It answers at once and works on in the background.
Deno.serve(async (req) => {
  const expected = await store.cronKey();
  if (!expected || req.headers.get('x-cron-key') !== expected) return new Response('Forbidden', { status: 403 });
  const openaqKey = env('OPENAQ_API_KEY');
  if (!openaqKey) return new Response('OPENAQ_API_KEY is not set', { status: 500 });
  EdgeRuntime.waitUntil(ingest({ store, openaqKey, site, send }).catch((e) => console.error('run failed', e)));
  return new Response('started', { status: 202 });
});
