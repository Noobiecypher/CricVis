import { describe, expect, it } from 'vitest';
import { GROUNDS } from '../shared/grounds';
import { NEAREST_METRO, lastLeg } from '../src/metro';

// Grounds known to be far from any metro line; the site tells players to take an auto or cab.
const FAR_FROM_METRO = new Set(['nit-delhi', 'barwala', 'chhotu-ram']);

describe('nearest metro', () => {
  it('lists a metro station for every ground, within 5 km unless flagged as far', () => {
    for (const g of GROUNDS) {
      const near = NEAREST_METRO[g.id];
      expect(near?.length, g.id).toBeGreaterThan(0);
      if (!FAR_FROM_METRO.has(g.id)) expect(near[0].km, g.id).toBeLessThanOrEqual(5);
      expect(near[0].km).toBeLessThanOrEqual(near[near.length - 1].km);
    }
  });
  it('gives walk times in steps of five minutes, and no walk for long distances', () => {
    expect(lastLeg(0.3)).toBe('about 5 min walk');
    expect(lastLeg(1.2)).toBe('about 20 min walk');
    expect(lastLeg(9)).toMatch(/too far to walk/);
  });
});
