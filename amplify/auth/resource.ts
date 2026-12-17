import { defineAuth, secret } from '@aws-amplify/backend';

/**
 * Player accounts (Amazon Cognito). Email and password for now; codes for confirming an email and for
 * resetting a forgotten password are sent by email, which Cognito does for free (up to 50 a day).
 * Google sign-in through Cognito's hosted OAuth flow. Phone numbers are left out for now (SMS costs money and needs DLT
 * registration in India).
 */
export const auth = defineAuth({
  loginWith: {
    email: {
      verificationEmailStyle: 'CODE',
      verificationEmailSubject: 'Your Clear Air Window code',
      verificationEmailBody: (code) => `Your Clear Air Window code is ${code()}. It expires in 1 hour. If you didn't ask for it, you can ignore this email.`,
    },
    // "Continue with Google". The OAuth client lives in the project owner's Google Cloud console; its id and secret
    // are sandbox secrets (npx ampx sandbox secret set GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).
    externalProviders: {
      google: {
        clientId: secret('GOOGLE_CLIENT_ID'),
        clientSecret: secret('GOOGLE_CLIENT_SECRET'),
        scopes: ['email', 'profile', 'openid'],
        attributeMapping: { email: 'email', emailVerified: 'email_verified', preferredUsername: 'given_name' },
      },
      callbackUrls: [
        'http://localhost:4317/', 'http://localhost:5173/',
        'https://preview-4fmu--cricvis.amplify.app/',
      ],
      logoutUrls: [
        'http://localhost:4317/', 'http://localhost:5173/',
        'https://preview-4fmu--cricvis.amplify.app/',
      ],
    },
  },
  userAttributes: {
    preferredUsername: { mutable: true, required: false },
  },
  accountRecovery: 'EMAIL_ONLY',
});
