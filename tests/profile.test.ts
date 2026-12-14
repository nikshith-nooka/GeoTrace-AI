import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { continueAsGuest, createAccount, resetSessionCache, signOut } from '../services/accounts';
import { db } from '../services/db';
import { alertFor, DEFAULT_PROFILE, formatDistance, formatHour, HEALTH_NOTE, loadProfile, localiseTimes, parseProfile, personalAdvice, resetProfileCache, saveProfile } from '../services/profile';
import { lastPlace } from '../services/geoService';

beforeEach(async () => { localStorage.clear(); resetSessionCache(); resetProfileCache(); await db.accounts.clear(); await db.places.clear(); });

describe('stored settings', () => {
  it('drops malformed values instead of breaking a screen', () => {
    expect(parseProfile(null)).toEqual(DEFAULT_PROFILE);
    const p = parseProfile({ homeCity: { name: 'X', lat: 200, lng: 0 }, sensitivities: ['asthma', 'nonsense', 'asthma'], distance: 'yards', clock: '12h', alertAt: 77, theme: 'neon', mapTheme: 'night', setup: 'done' });
    expect(p).toMatchObject({ homeCity: null, sensitivities: ['asthma'], distance: 'km', clock: '12h', alertAt: 101, theme: 'system', mapTheme: 'night', setup: 'done' });
  });
  it('keeps settings per person: a guest and an account do not share them', async () => {
    continueAsGuest();
    saveProfile({ sensitivities: ['children'], alertAt: 51 });
    await createAccount('a@example.com', 'Asha', 'password-1');
    expect(loadProfile().sensitivities).toEqual([]);
    saveProfile({ homeCity: { name: 'Pune', lat: 18.52, lng: 73.86 } });
    continueAsGuest();
    expect(loadProfile()).toMatchObject({ sensitivities: ['children'], alertAt: 51, homeCity: null });
    resetProfileCache();
    expect(loadProfile().alertAt).toBe(51); // read back from storage
  });
  it('with nobody signed in, changes last for this visit only', () => {
    signOut();
    saveProfile({ clock: '12h' });
    expect(loadProfile().clock).toBe('12h');
    resetProfileCache();
    expect(loadProfile().clock).toBe('24h');
  });
  it('the home city becomes the chat and dashboard default place', () => {
    continueAsGuest();
    expect(lastPlace().name).toBe('New Delhi');
    saveProfile({ homeCity: { name: 'Lima, Peru', lat: -12.05, lng: -77.04 } });
    expect(lastPlace()).toEqual({ name: 'Lima, Peru', lat: -12.05, lng: -77.04 });
  });
});

describe('guidance for the person (general, never a diagnosis)', () => {
  it('uses the EPA advice for everyone when no sensitivity is chosen', () => {
    expect(personalAdvice(120, [])).toEqual({ headline: expect.stringContaining('heart or lung'), notes: [] });
  });
  it('is one step stricter for sensitive people at Moderate, with a note per group', () => {
    const a = personalAdvice(80, ['asthma', 'children']);
    expect(a.headline).toMatch(/more sensitive than most/);
    expect(a.notes).toHaveLength(2);
    expect(a.notes[0]).toMatch(/action plan/);
    expect(personalAdvice(30, ['asthma']).notes).toEqual([]);
    expect(personalAdvice(320, ['heart']).headline).toMatch(/Stay indoors/);
  });
  it('never names a condition the person has or suggests a dose', () => {
    for (const aqi of [20, 80, 130, 180, 250, 400]) {
      const { headline, notes } = personalAdvice(aqi, ['asthma', 'heart', 'children', 'older', 'pregnant', 'outdoor']);
      for (const t of [headline, ...notes]) expect(t).not.toMatch(/you have (asthma|copd)|\bdose\b|\bmg\b/i);
    }
    expect(HEALTH_NOTE).toMatch(/not medical advice/);
  });
});

describe('alert level', () => {
  const hours = [{ time: '10:00', aqi: 90 }, { time: '11:00', aqi: 95 }, { time: '12:00', aqi: 104 }, { time: '13:00', aqi: 130 }];
  it('alerts now, later with the first hour, or not at all', () => {
    expect(alertFor(110, hours, 101)).toEqual({ when: 'now', aqi: 110, time: '' });
    expect(alertFor(90, hours, 101)).toEqual({ when: 'later', aqi: 104, time: '12:00' });
    expect(alertFor(90, hours, 151)).toBeNull();
  });
});

describe('units', () => {
  it('formats distance in km or miles', () => {
    expect(formatDistance(1.234, 'km')).toBe('1.2 km');
    expect(formatDistance(16.1, 'mi')).toBe('10 mi');
    expect(formatDistance(3, 'mi')).toBe('1.9 mi');
  });
  it('formats hours on a 24-hour or 12-hour clock, also inside sentences', () => {
    expect(formatHour('14:00', '24h')).toBe('14:00');
    expect(formatHour('14:00', '12h')).toBe('2 pm');
    expect(formatHour('00:30', '12h')).toBe('12:30 am');
    expect(localiseTimes('cleanest around 05:00 (AQI 40), worst at 19:00.', '12h')).toBe('cleanest around 5 am (AQI 40), worst at 7 pm.');
    expect(localiseTimes('PM2.5 41.9', '12h')).toBe('PM2.5 41.9');
  });
});
