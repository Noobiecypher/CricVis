import { defineFunction, secret } from '@aws-amplify/backend';

/**
 * Runs on an EventBridge schedule: pulls live station readings and model
 * forecasts, scores every ground, stores the result and sends alerts.
 */
export const ingest = defineFunction({
  name: 'ingest',
  entry: './handler.ts',
  schedule: 'every 15m',
  timeoutSeconds: 120,
  memoryMB: 512,
  runtime: 22,
  environment: {
    OPENAQ_API_KEY: secret('OPENAQ_API_KEY'),
  },
});
