import { afterEach, expect, it, vi } from 'vitest';
import type { GroundStatus } from '../shared/types';
import sample from '../public/sample-status.json';
import { whatsappLink } from '../src/share';

const grounds = sample.grounds as unknown as GroundStatus[];
const message = (g: GroundStatus) => {
  vi.stubGlobal('location', { origin: 'https://example.test' });
  return new URL(whatsappLink(g, g.forecast[2].time, g.forecast[4].time, 44)).searchParams.get('text')!;
};
afterEach(() => { vi.unstubAllGlobals(); });

it('writes a WhatsApp message with no emoji, which some computers show as �', () => {
  for (const g of grounds) {
    const text = message(g);
    expect(text).not.toMatch(/\p{Extended_Pictographic}|\uFFFD|undefined|null/u);
    expect(text.split('\n')[0]).toBe(`*Cricket practice: ${g.name}*`);
    expect(text.indexOf('example.test')).toBeLessThan(text.indexOf('google.com/maps'));
  }
});
