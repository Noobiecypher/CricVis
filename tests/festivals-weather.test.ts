import { describe, expect, it } from 'vitest';
import { aqiFromPm25 } from '../shared/aqi';
import { festivalAt, upcomingFestivals } from '../shared/festivals';
import { bestWindow, correctForecast, withWeather } from '../shared/forecast';
import { blocksPractice, weatherFlags } from '../shared/weather';

describe('Indian AQI from PM2.5', () => {
  it('follows the CPCB breakpoints', () => {
    expect(aqiFromPm25(0)).toBe(0);
    expect(aqiFromPm25(30)).toBe(50);
    expect(aqiFromPm25(60)).toBe(100);
    expect(aqiFromPm25(90)).toBe(200);
    expect(aqiFromPm25(120)).toBe(300);
    expect(aqiFromPm25(250)).toBe(400);
    expect(aqiFromPm25(1000)).toBe(500);
    expect(aqiFromPm25(null)).toBeNull();
  });
});

describe('festivals', () => {
  it("raises New Year's Eve night and nothing on an ordinary evening", () => {
    // 23:30 IST on 31 Dec is 18:00 UTC
    expect(festivalAt('2026-12-31T18:00:00.000Z')?.festival.name).toBe("New Year's Eve");
    expect(festivalAt('2026-12-30T18:00:00.000Z')).toBeNull();
  });

  it('applies the festival factor to the forecast', () => {
    const now = new Date('2026-12-31T12:00:00Z');
    const points = [12, 13, 14, 15, 16, 17, 18, 19].map((h) => ({ time: `2026-12-31T${h}:00:00.000Z`, pm25: 100 }));
    const f = correctForecast(points, null, null, now);
    const late = f.find((p) => p.time === '2026-12-31T18:00:00.000Z')!;
    const early = f.find((p) => p.time === '2026-12-31T12:00:00.000Z')!;
    expect(early.pm25).toBe(100);
    expect(late.pm25).toBe(130);
    expect(late.festival).toBe('nye-2026');
  });

  it('lists what is coming up', () => {
    const list = upcomingFestivals(new Date('2026-12-17T09:00:00Z'), 21);
    expect(list[0].festival.name).toBe("New Year's Eve");
    expect(list[0].starts).toBe('2026-12-31T15:30:00.000Z');
  });
});

describe('weather in the best window', () => {
  const now = new Date('2026-12-17T00:00:00Z'); // 5:30 am IST
  const points = Array.from({ length: 36 }, (_, h) => ({
    time: new Date(now.getTime() + h * 3.6e6).toISOString(),
    pm25: 100 + Math.abs(h - 10) * 10, // cleanest 10:00 UTC
  }));

  it('flags fog, rain and gusts, and only notes a breeze', () => {
    expect(weatherFlags({ visibilityM: 150 })).toEqual(['dense-fog']);
    expect(blocksPractice({ visibilityM: 800 })).toBe(true);
    expect(blocksPractice({ windKmh: 28, gustKmh: 35 })).toBe(false);
    expect(blocksPractice({ rainPct: 70 })).toBe(true);
  });

  it('steps around a foggy or rainy cleanest hour', () => {
    const weather = points.map((p, h) => ({ time: p.time, visibilityM: h >= 9 && h <= 11 ? 500 : 5000, rainPct: 0 }));
    const w = bestWindow(withWeather(correctForecast(points, null, null, now), weather), now)!;
    expect(w.weatherIgnored).toBeUndefined();
    expect(['2026-12-17T09:00:00.000Z', '2026-12-17T10:00:00.000Z', '2026-12-17T11:00:00.000Z']).not.toContain(w.start);
  });

  it('falls back to air alone when the weather rules out every window', () => {
    const weather = points.map((p) => ({ time: p.time, rainPct: 90 }));
    const w = bestWindow(withWeather(correctForecast(points, null, null, now), weather), now)!;
    expect(w.weatherIgnored).toBe(true);
  });
});

describe('festival notice window', () => {
  it("shows New Year's Eve only from 3 days before", () => {
    expect(upcomingFestivals(new Date('2026-12-17T09:00:00Z'), 3)).toHaveLength(0);
    expect(upcomingFestivals(new Date('2026-12-28T09:00:00Z'), 3)).toHaveLength(0); // 3 days 6 h before
    expect(upcomingFestivals(new Date('2026-12-28T18:00:00Z'), 3)[0].festival.name).toBe("New Year's Eve");
    expect(upcomingFestivals(new Date('2026-12-31T20:00:00Z'), 3)[0].festival.name).toBe("New Year's Eve"); // under way
    expect(upcomingFestivals(new Date('2027-01-01T00:00:00Z'), 3)).toHaveLength(0); // over
  });
});
