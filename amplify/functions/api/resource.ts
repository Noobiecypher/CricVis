import { defineFunction } from '@aws-amplify/backend';

/** Public read API for the dashboard plus the alert sign-up endpoint. */
export const api = defineFunction({
  name: 'api',
  entry: './handler.ts',
  timeoutSeconds: 15,
  memoryMB: 256,
  runtime: 22,
});
