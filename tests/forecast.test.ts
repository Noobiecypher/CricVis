import { describe, expect, it } from 'vitest';
import { applyCalibration, fitCalibration } from '../shared/calibrate';
import { bestWindow, correctForecast } from '../shared/forecast';
import { decideAlerts } from '../shared/alerts';
import type { GroundStatus } from '../shared/types';

describe('calibration', () => {
  it('recovers a squeezed, rescaled relationship', () => {
    const pairs = Array.from({ length: 30 }, (_, i) => {
      const model = 30 + i * 8;
      return { model, observed: Math.exp(2 + 0.6 * Math.log(model)) };
    });
    const c = fitCalibration(pairs)!;
    expect(c.b).toBeCloseTo(0.6, 2);
    expect(c.a).toBeCloseTo(2, 2);
    expect(applyCalibration(c, 100)).toBeCloseTo(Math.exp(2 + 0.6 * Math.log(100)), 3);
  });

  it('refuses to fit on too little data', () => {
    expect(fitCalibration([{ model: 100, observed: 120 }])).toBeNull();
  });
});

describe('forecast windows', () => {
  const now = new Date('2026-12-17T00:00:00Z'); // 5:30 am IST
  const points = Array.from({ length: 36 }, (_, h) => ({
    time: new Date(now.getTime() + h * 3.6e6).toISOString(),
    // cleanest at 10:00 UTC (3:30 pm IST)
    pm25: 100 + Math.abs(h - 10) * 10,
  }));

  it('matches the live reading now and fades back to the model later', () => {
    const f = correctForecast(points, 200, points[0].pm25, now);
    expect(f[0].pm25).toBeCloseTo(200, 0);
    expect(f[30].pm25 / f[30].modelPm25).toBeLessThan(1.05);
  });

  it('picks the cleanest 2-hour block inside practice hours', () => {
    const w = bestWindow(correctForecast(points, null, null, now), now)!;
    expect(['2026-12-17T09:00:00.000Z', '2026-12-17T10:00:00.000Z']).toContain(w.start);
  });
});

describe('alerts', () => {
  const at = new Date('2026-12-17T04:30:00Z'); // 10 am IST
  const status = (pm: number, conf = 0.7) => ({
    id: 'g', name: 'G', campus: 'C', category: 'Moderate', advice: 'ok',
    cautiousPm25: pm, estimate: { pm25: pm * 0.8, low: pm * 0.6, high: pm, confidence: conf, confidenceLabel: 'high', confidenceReason: '' },
  }) as unknown as GroundStatus;

  it('sends once when a ground clears, then stays quiet', () => {
    const first = decideAlerts([status(85)], new Map(), at);
    expect(first.messages).toHaveLength(1);
    const again = decideAlerts([status(85)], new Map(first.next.map((s) => [s.groundId, s])), new Date(at.getTime() + 15 * 60000));
    expect(again.messages).toHaveLength(0);
  });

  it('does not alert on low-confidence data', () => {
    expect(decideAlerts([status(50, 0.1)], new Map(), at).messages).toHaveLength(0);
  });
});
