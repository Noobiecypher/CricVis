import { defineAuth } from '@aws-amplify/backend';

/**
 * Player accounts (Amazon Cognito). Email and password for now; codes for confirming an email and for
 * resetting a forgotten password are sent by email, which Cognito does for free (up to 50 a day).
 * Google sign-in and phone numbers can be added here once a Google OAuth client and SMS sending are set up.
 */
export const auth = defineAuth({
  loginWith: {
    email: {
      verificationEmailStyle: 'CODE',
      verificationEmailSubject: 'Your Clear Air Window code',
      verificationEmailBody: (code) => `Your Clear Air Window code is ${code()}. It expires in 1 hour. If you didn't ask for it, you can ignore this email.`,
    },
  },
  userAttributes: {
    preferredUsername: { mutable: true, required: false },
  },
  accountRecovery: 'EMAIL_ONLY',
});
