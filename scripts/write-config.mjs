// Copies the deployed API URL from amplify_outputs.json into public/config.json,
// which the web app reads at startup. Run after `ampx pipeline-deploy` or `ampx sandbox`.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

if (!existsSync('amplify_outputs.json')) {
  console.warn('amplify_outputs.json not found; the app will fall back to sample data.');
  process.exit(0);
}
const outputs = JSON.parse(readFileSync('amplify_outputs.json', 'utf8'));
const apiUrl = outputs?.custom?.apiUrl;
if (!apiUrl) throw new Error('amplify_outputs.json has no custom.apiUrl');
const a = outputs.auth;
const auth = a ? { region: a.aws_region, userPoolId: a.user_pool_id, userPoolClientId: a.user_pool_client_id, oauth: a.oauth?.domain ? { domain: a.oauth.domain, providers: a.oauth.identity_providers?.map((p) => (p === 'GOOGLE' ? 'Google' : p)) ?? [] } : null } : null;
writeFileSync('public/config.json', JSON.stringify({ apiUrl, auth }, null, 2));
console.log(`public/config.json -> ${apiUrl}`);
