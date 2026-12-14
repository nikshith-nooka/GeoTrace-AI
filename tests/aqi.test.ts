import { describe, expect, it } from 'vitest';
import { band, category, level, shortName } from '../services/aqi';

describe('EPA AQI categories', () => {
  it('uses the EPA band edges', () => {
    expect(category(0)).toBe('Good');
    expect(category(50)).toBe('Good');
    expect(category(51)).toBe('Moderate');
    expect(category(100)).toBe('Moderate');
    expect(category(101)).toBe('Unhealthy for Sensitive Groups');
    expect(category(150)).toBe('Unhealthy for Sensitive Groups');
    expect(category(151)).toBe('Unhealthy');
    expect(category(201)).toBe('Very Unhealthy');
    expect(category(301)).toBe('Hazardous');
    expect(category(999)).toBe('Hazardous');
  });
  it('rounds before choosing a band', () => {
    expect(category(50.4)).toBe('Good');
    expect(category(50.6)).toBe('Moderate');
  });
  it('gives a level and plain advice for every band', () => {
    expect([0, 75, 125, 175, 250, 400].map(level)).toEqual([0, 1, 2, 3, 4, 5]);
    for (const a of [10, 75, 125, 175, 250, 400]) expect(band(a).advice.length).toBeGreaterThan(20);
    expect(shortName('Unhealthy for Sensitive Groups')).toBe('Unhealthy (Sensitive)');
  });
});
