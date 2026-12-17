import { PublishCommand, SNSClient } from '@aws-sdk/client-sns';
import { decideAlerts } from '../../../shared/alerts.js';
import { GROUNDS } from '../../../shared/grounds.js';
import { collect } from '../../lib/collect.js';
import { loadAlertState, saveAlertState, saveRun } from '../../lib/store.js';

const sns = new SNSClient({});

/** Triggered by EventBridge every 15 minutes. */
export const handler = async () => {
  const now = new Date();
  const apiKey = process.env.OPENAQ_API_KEY;
  if (!apiKey) throw new Error('OPENAQ_API_KEY secret is not set');

  const { stations, statuses, openaqOk, modelOk, weatherOk } = await collect(GROUNDS, apiKey, now);
  await saveRun(statuses, stations, now, { stations: stations.length, openaqOk, modelOk, weatherOk });

  const topicArn = process.env.ALERT_TOPIC_ARN;
  let sent = 0;
  if (topicArn && openaqOk) {
    const { messages, next } = decideAlerts(statuses, await loadAlertState(), now);
    for (const m of messages) {
      await sns.send(new PublishCommand({
        TopicArn: topicArn,
        Subject: m.subject.slice(0, 99),
        Message: m.body,
        MessageAttributes: {
          type: { DataType: 'String', StringValue: 'clear-now' },
          groundId: { DataType: 'String', StringValue: m.groundId },
          pm25: { DataType: 'Number', StringValue: String(m.pm25) },
        },
      }));
      sent++;
    }
    await saveAlertState(next);
  }

  console.log(JSON.stringify({
    stations: stations.length, openaqOk, modelOk, alerts: sent,
    grounds: statuses.map((s) => ({ id: s.id, pm25: s.estimate.pm25, conf: s.estimate.confidenceLabel, cal: s.calibration.method })),
  }));
  return { stations: stations.length, alerts: sent };
};
