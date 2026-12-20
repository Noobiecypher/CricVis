// Bundles each Lambda function in amplify/functions into one file, which is what AWS SAM runs.
import { build } from 'esbuild';

for (const name of ['api', 'ingest']) {
  await build({
    entryPoints: [`amplify/functions/${name}/handler.ts`], outfile: `aws/build/${name}/index.js`,
    bundle: true, format: 'cjs', platform: 'node', target: 'node22', logLevel: 'warning',
  });
}
console.log('aws/build: api, ingest');
