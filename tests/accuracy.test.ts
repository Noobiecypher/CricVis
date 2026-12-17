import { describe, expect, it } from 'vitest';
import { actualsAt, predictionsAt, scoreAccuracy, type Actual, type Prediction } from '../shared/accuracy';
import type { GroundStatus, StationReading } from '../shared/types';

const now = new Date('2026-12-17T10:20:00Z');

describe('accuracy record', () => {
  it('keeps only the chosen lead times', () => {
    const forecast = Array.from({ length: 74 }, (_, h) => ({ time: new Date(Date.parse('2026-12-17T10:00:00Z') + h * 3.6e6).toISOString(), pm25: 50, modelPm25: 60 }));
    const p = predictionsAt([{ id: 'g', forecast } as unknown as GroundStatus], now);
    expect(p.map((x) => x.lead)).toEqual([1, 3, 6, 12, 18, 24, 36, 48, 60, 72]);
    expect(p[0].target).toBe('2026-12-17T11:00:00.000Z');
  });

  it('uses only a near, fresh, plausible monitor as the actual', () => {
    const g = { id: 'g', name: 'G', campus: '', lat: 28.6, lon: 77.2 };
    const st = (id: string, lat: number, pm25: number, minsAgo: number): StationReading =>
      ({ stationId: id, name: id, provider: 'x', lat, lon: 77.2, pm25, observedAt: new Date(now.getTime() - minsAgo * 60000).toISOString() });
    expect(actualsAt([g], [st('far', 28.7, 80, 5)], now)).toEqual([]); // 11 km
    expect(actualsAt([g], [st('old', 28.601, 80, 400)], now)).toEqual([]);
    expect(actualsAt([g], [st('zero', 28.601, 0, 5)], now)).toEqual([]);
    const [a] = actualsAt([g], [st('near', 28.61, 70, 30), st('nearer', 28.601, 90, 10)], now);
    expect(a.stationId).toBe('nearer');
    expect(a.hour).toBe('2026-12-17T10:00:00.000Z');
  });

  it('scores ours against the raw model, by lead time', () => {
    const preds: Prediction[] = [];
    const acts: Actual[] = [];
    for (let h = 0; h < 40; h++) {
      const hour = new Date(Date.parse('2026-12-15T00:00:00Z') + h * 3.6e6).toISOString();
      acts.push({ groundId: 'g', hour, pm25: 100, stationId: 's', km: 1 });
      preds.push({ groundId: 'g', target: hour, lead: 3, pm25: h % 4 ? 110 : 140, model: 150 }); // 3 in 4 close
      preds.push({ groundId: 'g', target: hour, lead: 48, pm25: 160, model: 160 });
    }
    const s = scoreAccuracy(preds, acts, now);
    const [next6, tomorrow, days] = s.buckets;
    expect(next6.pairs).toBe(40);
    expect(next6.close).toBe(75);
    expect(next6.modelClose).toBe(0);
    expect(tomorrow.pairs).toBe(0);
    expect(tomorrow.close).toBeNull();
    expect(days.close).toBe(0);
    expect(s.grounds).toBe(1);
  });
});
