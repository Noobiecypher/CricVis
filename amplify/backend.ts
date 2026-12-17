import { defineBackend } from '@aws-amplify/backend';
import { Duration, RemovalPolicy, Stack } from 'aws-cdk-lib';
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb';
import { FunctionUrlAuthType, HttpMethod } from 'aws-cdk-lib/aws-lambda';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { Topic } from 'aws-cdk-lib/aws-sns';
import type { UserPoolDomain } from 'aws-cdk-lib/aws-cognito';
import { api } from './functions/api/resource';
import { ingest } from './functions/ingest/resource';
import { auth } from './auth/resource';

/**
 * Architecture
 *   EventBridge (every 15 min) -> ingest Lambda -> OpenAQ + Open-Meteo
 *                                             -> DynamoDB (scores, stations, history)
 *                                             -> SNS topic -> captains' email
 *   Amplify Hosting (React app) -> api Lambda (Function URL) -> DynamoDB / SNS subscribe
 *                               -> Cognito user pool (player sign-in)
 */
const backend = defineBackend({ auth, ingest, api });

// Passwords: at least 8 characters with a letter and a number (no forced symbols or capitals).
const { cfnUserPool } = backend.auth.resources.cfnResources;
cfnUserPool.policies = {
  passwordPolicy: { minimumLength: 8, requireLowercase: true, requireNumbers: true, requireSymbols: false, requireUppercase: false, temporaryPasswordValidityDays: 7 },
};

const ingestFn = backend.ingest.resources.lambda;
const apiFn = backend.api.resources.lambda;
const stack = Stack.of(ingestFn);

const table = new Table(stack, 'ClearAirTable', {
  partitionKey: { name: 'pk', type: AttributeType.STRING },
  sortKey: { name: 'sk', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  timeToLiveAttribute: 'ttl',
  removalPolicy: RemovalPolicy.DESTROY,
});

const topic = new Topic(stack, 'ClearAirAlerts', { displayName: 'Clear Air Window' });

table.grantReadWriteData(ingestFn);
// The api reads everything and writes only players' saved settings (USER#… items).
table.grantReadData(apiFn);
apiFn.addToRolePolicy(new PolicyStatement({
  actions: ['dynamodb:PutItem'],
  resources: [table.tableArn],
  conditions: { 'ForAllValues:StringLike': { 'dynamodb:LeadingKeys': ['USER#*'] } },
}));
topic.grantPublish(ingestFn);
apiFn.addToRolePolicy(new PolicyStatement({
  actions: ['sns:Subscribe', 'sns:ListSubscriptionsByTopic'],
  resources: [topic.topicArn],
}));
// Signed-in players manage their own alert emails (the handler checks each subscription is theirs).
apiFn.addToRolePolicy(new PolicyStatement({
  actions: ['sns:GetSubscriptionAttributes', 'sns:SetSubscriptionAttributes', 'sns:Unsubscribe'],
  resources: [`${topic.topicArn}:*`],
}));

backend.api.addEnvironment('USER_POOL_ID', backend.auth.resources.userPool.userPoolId);
backend.api.addEnvironment('USER_POOL_CLIENT_ID', backend.auth.resources.userPoolClient.userPoolClientId);
// The hosted sign-in domain that "Continue with Google" goes through (only there once Google is configured).
const domain = backend.auth.resources.userPool.node.children.find((c) => c.node.id.endsWith('UserPoolDomain')) as UserPoolDomain | undefined;
if (domain?.domainName) {
  backend.api.addEnvironment('OAUTH_DOMAIN', `${domain.domainName}.auth.${stack.region}.amazoncognito.com`);
}

for (const fn of [backend.ingest, backend.api]) {
  fn.addEnvironment('TABLE_NAME', table.tableName);
  fn.addEnvironment('ALERT_TOPIC_ARN', topic.topicArn);
}

const url = apiFn.addFunctionUrl({
  authType: FunctionUrlAuthType.NONE,
  cors: {
    allowedOrigins: ['*'],
    allowedMethods: [HttpMethod.GET, HttpMethod.POST, HttpMethod.PUT, HttpMethod.DELETE],
    allowedHeaders: ['content-type', 'authorization'],
    maxAge: Duration.hours(1),
  },
});

backend.addOutput({
  custom: {
    apiUrl: url.url,
    tableName: table.tableName,
    alertTopicArn: topic.topicArn,
  },
});
