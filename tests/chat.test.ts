import { afterEach, describe, expect, it, vi } from 'vitest';
import { expandAbbreviations, intentOf, placeIn, reply, retrieve } from '../services/chat';
import { EMERGENCY, NO_DIAGNOSIS, NOT_SURE, NOTES } from '../data/notes';
import { clearHttpCache } from '../services/http';
import sydney from './fixtures/air-sydney.json';

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

describe('routing', () => {
  it('sends live questions to live data and general ones to the notes', () => {
    expect(intentOf('Is it safe to run?')).toBe('live');
    expect(intentOf('What is the air quality in Tokyo')).toBe('live');
    expect(intentOf('Is it safe to run when the air is polluted?')).toBe('notes');
    expect(intentOf('Explain PM2.5 levels')).toBe('notes');
    expect(intentOf('When is the best time to go out in Chennai?')).toBe('forecast');
    expect(intentOf("Today's health tip")).toBe('tip');
  });
  it('treats a yes-or-no outdoor plan as a live question, unless it is about air in general', () => {
    expect(intentOf('is it okay to take the dog for a walk in Pune')).toBe('live');
    expect(intentOf('fine to go out for a run now?')).toBe('live');
    expect(intentOf('is it a good idea to cycle today')).toBe('live');
    expect(intentOf('is it ok to go for a run when the air is polluted')).toBe('notes');
  });
  it('spells out WHO and EPA but leaves the question word alone', () => {
    expect(expandAbbreviations('the who guideline for pm10')).toBe('the World Health Organization (WHO) guideline for pm10');
    expect(expandAbbreviations("what's who's level for no2")).toContain('World Health Organization (WHO)');
    expect(expandAbbreviations('who is most at risk')).toBe('who is most at risk');
    expect(expandAbbreviations('what does epa say')).toBe('what does US Environmental Protection Agency (EPA) say');
  });
  it('puts safety first', () => {
    expect(intentOf("I can't breathe")).toBe('emergency');
    expect(intentOf('my mum has chest pain after the smog')).toBe('emergency');
    for (const t of [
      "I can’t breathe",
      "I am having an asthma attack",
      "I can't catch my breath",
      "severe shortness of breath",
      "my chest feels tight",
      "pain in my chest",
      "I think I'm having a heart attack",
      "my lips are turning blue",
      "my baby stopped breathing",
      "my son is gasping",
      "I feel like I'm suffocating",
      "wheezing badly",
      "my inhaler isn't helping and I'm getting worse",
      "I need an ambulance",
      "he's not responding after inhaling smoke",
      "mum is blue around the mouth",
      "breathing is really hard right now",
      "she can barely talk, her breathing is so bad",
      "my lungs are closing up",
      "it feels like an elephant is sitting on my chest",
      "my kid is panting and his ribs are sucking in",
      "my heart is racing and I feel dizzy from the smoke",
      "my throat is closing up",
      "I keep coughing up blood",
      "my husband fell down and won't get up",
      "I am choking",
      "my asthma is really bad and nothing helps",
      "severe chest pressure",
      "I need help, I can't get any air",
      "my newborn is making grunting noises when breathing",
      "crushing feeling in my chest",
      "grandpa is confused and his fingers are blue",
      "I inhaled smoke from a fire and feel sick",
      "having trouble getting air",
      'there is a fire and I breathed in smoke', 'carbon monoxide alarm is going off', 'I feel like I am dying',
    ]) expect(intentOf(t), t).toBe('emergency');
    for (const t of [
      "does pollution cause asthma attacks",
      "can smog trigger a heart attack",
      "why do people get short of breath on bad air days",
      "how do I breathe cleaner air",
      "why does smog make breathing hard",
    ]) expect(intentOf(t), t).toBe('notes');
    expect(intentOf('Do I have asthma?')).toBe('diagnosis');
    expect(intentOf('which medicine for a smog cough')).toBe('diagnosis');
  });
  it('reads the place out of a question', () => {
    expect(placeIn('Is it safe to run in New York today?')).toBe('New York');
    expect(placeIn('best time for a walk in Chennai?')).toBe('Chennai');
    expect(placeIn('how is the air here')).toBeNull();
    expect(placeIn('what about tomorrow in the morning')).toBeNull();
  });
});

describe('answers', () => {
  it('never diagnoses and points emergencies to emergency services', async () => {
    expect(await reply('Do I have COPD?')).toBe(NO_DIAGNOSIS);
    expect(await reply('my friend is struggling to breathe')).toBe(EMERGENCY);
    expect(NO_DIAGNOSIS).toMatch(/cannot diagnose/);
    expect(EMERGENCY).toMatch(/emergency number/);
  });
  it('finds the right note for a reworded question', async () => {
    const [top] = await retrieve('will a cloth mask stop fine particles');
    expect(top.note.id).toBe('masks');
    expect(await reply('Explain PM2.5 levels')).toBe(NOTES.find(n => n.id === 'pm25')!.answer);
  });
  it('answers a question about one AQI value with the note for its band', async () => {
    const note = (id: string) => NOTES.find(n => n.id === id)!.answer;
    expect(await reply('what does an aqi of 60 mean')).toBe(note('moderate'));
    expect(await reply('What does an AQI of 60 mean?')).toBe(note('moderate'));
    expect(await reply('aqi 180, what does that mean')).toBe(note('unhealthy'));
    expect(await reply('what does 350 aqi mean')).toBe(note('hazardous'));
    expect(await reply('What is AQI?')).toBe(note('aqi')); // no value: the general note
  });
  it('turns away off-topic questions politely', async () => {
    expect(await reply('what is the capital of France')).toBe(NOT_SURE);
  });
  it('answers live questions with the real AQI for the named place', async () => {
    const f = vi.fn(async (url: string) => ({ ok: true, status: 200, json: async () =>
      (url.includes('geocoding') ? { results: [{ name: 'Perth', latitude: -31.95, longitude: 115.86, admin1: 'Western Australia', country: 'Australia' }] } : sydney) }) as Response);
    vi.stubGlobal('fetch', f);
    const text = await reply('Is it safe to run in Perth?');
    expect(text).toContain(`US AQI is ${sydney.current.us_aqi}`);
    expect(text).toContain('Perth, Western Australia, Australia');
    expect(text).toContain('Copernicus');
  });
  it('gives no AQI, advice or forecast when every main pollutant read 0 (data probably missing)', async () => {
    clearHttpCache();
    const empty = structuredClone(sydney);
    Object.assign(empty.current, { pm2_5: 0, pm10: 0, nitrogen_dioxide: 0, ozone: 0, us_aqi: 0 });
    localStorage.setItem('geotrace_last_place', JSON.stringify({ name: 'Sydney', lat: -33.87, lng: 151.21 }));
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => empty }) as Response));
    for (const q of ['Is it safe to run?', 'When is the best time to go out?']) {
      const text = await reply(q);
      expect(text).toMatch(/data is missing/);
      expect(text).not.toMatch(/AQI (is )?\d/);
    }
    clearHttpCache();
  });
  it('uses the last place looked at when no place is named, and degrades when offline', async () => {
    localStorage.setItem('geotrace_last_place', JSON.stringify({ name: 'Sydney', lat: -33.87, lng: 151.21 }));
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => sydney }) as Response));
    expect(await reply('Is it safe to run?')).toContain('Right now in Sydney');
    vi.stubGlobal('navigator', { onLine: false });
    expect(await reply('Is it safe to run?')).toContain('Right now in Sydney'); // the answer from a minute ago is reused
    clearHttpCache();
    const off = await reply('Is it safe to run?');
    expect(off).toMatch(/offline/);
    expect(off).toMatch(/general tip/);
  });
});
