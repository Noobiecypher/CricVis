import { defineBackend } from '@aws-amplify/backend';
import { Duration, RemovalPolicy, Stack } from 'aws-cdk-lib';
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb';
import { FunctionUrlAuthType, HttpMethod } from 'aws-cdk-lib/aws-lambda';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { Topic } from 'aws-cdk-lib/aws-sns';
import { api } from './functions/api/resource';
import { ingest } from './functions/ingest/resource';

/**
 * Architecture
 *   EventBridge (every 15 min) -> ingest Lambda -> OpenAQ + Open-Meteo
 *                                             -> DynamoDB (scores, stations, history)
 *                                             -> SNS topic -> captains' email
 *   Amplify Hosting (React app) -> api Lambda (Function URL) -> DynamoDB / SNS subscribe
 */
const backend = defineBackend({ ingest, api });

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
table.grantReadData(apiFn);
topic.grantPublish(ingestFn);
apiFn.addToRolePolicy(new PolicyStatement({
  actions: ['sns:Subscribe'],
  resources: [topic.topicArn],
}));

for (const fn of [backend.ingest, backend.api]) {
  fn.addEnvironment('TABLE_NAME', table.tableName);
  fn.addEnvironment('ALERT_TOPIC_ARN', topic.topicArn);
}

const url = apiFn.addFunctionUrl({
  authType: FunctionUrlAuthType.NONE,
  cors: {
    allowedOrigins: ['*'],
    allowedMethods: [HttpMethod.GET, HttpMethod.POST],
    allowedHeaders: ['content-type'],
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
