import { describe, expect, it } from 'vitest';
import { estimateGround } from '../shared/estimate';
import { rankStatuses } from '../shared/pipeline';
import type { GroundStatus, StationReading } from '../shared/types';

const now = new Date('2026-12-17T06:00:00Z');
const ago = (h: number) => new Date(now.getTime() - h * 3.6e6).toISOString();
const ground = { lat: 28.6, lon: 77.2 };
const st = (id: string, dLat: number, pm25: number, ageH: number): StationReading => ({
  stationId: id, name: id, provider: 'test', lat: 28.6 + dLat, lon: 77.2, pm25, observedAt: ago(ageH),
});

describe('estimateGround', () => {
  it('trusts a fresh station next door', () => {
    const e = estimateGround(ground, [st('next-door', 0.002, 150, 0.1)], now);
    expect(e.pm25).toBeCloseTo(150, 0);
    expect(e.confidenceLabel).toBe('high');
    expect(e.high! - e.low!).toBeLessThan(0.5 * 150);
  });

  it('gives low confidence and a wide range for one distant, old reading', () => {
    const e = estimateGround(ground, [st('far', 0.08, 150, 5)], now); // ~9 km, 5 h old
    expect(e.confidenceLabel).toBe('low');
    expect(e.high! - e.low!).toBeGreaterThan(1.2 * 150);
    expect(e.confidenceReason).toMatch(/stale/);
  });

  it('lets the near, fresh station dominate a far, old one', () => {
    const e = estimateGround(ground, [st('near', 0.005, 100, 0.2), st('far', 0.1, 300, 4)], now);
    expect(e.pm25!).toBeLessThan(110);
    expect(e.contributions[0].stationId).toBe('near');
  });

  it('ignores readings older than 12 hours or farther than 25 km', () => {
    const e = estimateGround(ground, [st('ancient', 0.001, 50, 20), st('remote', 0.5, 50, 0.1)], now);
    expect(e.pm25).toBeNull();
    expect(e.confidenceLabel).toBe('none');
  });

  it('falls back to the model, with low confidence, when no station is usable', () => {
    const e = estimateGround(ground, [], now, 200);
    expect(e.pm25).toBe(200);
    expect(e.confidenceLabel).toBe('low');
  });
});

describe('ranking', () => {
  it('ranks a well-measured ground above a slightly cleaner but poorly measured one', () => {
    const measured = estimateGround(ground, [st('a', 0.002, 120, 0.1)], now);
    const guessed = estimateGround(ground, [st('b', 0.09, 105, 6)], now);
    const mk = (id: string, e: typeof measured) => ({ id, estimate: e, cautiousPm25: e.high, rank: 0 }) as unknown as GroundStatus;
    const list = [mk('guessed', guessed), mk('measured', measured)];
    rankStatuses(list);
    expect(list.find((g) => g.id === 'measured')!.rank).toBe(1);
  });
});
