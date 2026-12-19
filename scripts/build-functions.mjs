// Bundles supabase/src into one file per function, which is what Supabase deploys.
import { build } from 'esbuild';

for (const name of ['api', 'ingest']) {
  await build({
    entryPoints: [`supabase/src/${name}.entry.ts`], outfile: `supabase/functions/${name}/index.js`,
    bundle: true, format: 'esm', platform: 'neutral', target: 'es2022', external: ['npm:*', 'node:*'], logLevel: 'warning',
  });
}
console.log('supabase/functions: api, ingest');
