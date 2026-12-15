// What people (or links) can type into the app: search text, coordinates and share links.
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_QUERY, parseCoords, searchPlace, suggestPlaces } from '../services/airData';
import { cleanName, compareQuery, parseCompare, parsePoint } from '../services/discover';

afterEach(() => { vi.unstubAllGlobals(); });

describe('search text', () => {
  it('cuts long text before it is sent anywhere', async () => {
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ results: [] }) }) as unknown as Response);
    vi.stubGlobal('fetch', f);
    await suggestPlaces('a'.repeat(5000));
    const name = new URL(String((f.mock.calls[0] as unknown[])[0])).searchParams.get('name')!;
    expect(name).toHaveLength(MAX_QUERY);
  });
  it('sends nothing for empty or blank text', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    expect(await searchPlace('   \n\t ')).toBeNull();
    expect(await suggestPlaces(' ')).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });
  it('reads coordinates only within the range of the Earth', () => {
    expect(parseCoords('90, 180')).toEqual({ lat: 90, lng: 180 });
    expect(parseCoords('-90 -180')).toEqual({ lat: -90, lng: -180 });
    for (const bad of ['90.1, 0', '0, 180.5', '1e2, 3', 'NaN, 1', 'Infinity, 0', '0x10, 1', `1, ${'1'.repeat(200)}`]) expect(parseCoords(bad)).toBeNull();
  });
});

describe('share and deep links', () => {
  const link = (s: string) => new URLSearchParams(s);
  it('reads a map link and rounds coordinates to 4 decimals', () => {
    expect(parsePoint(link('lat=28.613912345&lng=77.2090&name=New%20Delhi'))).toEqual({ name: 'New Delhi', lat: 28.6139, lng: 77.209 });
    expect(parsePoint(link('lat=1&lng=2'))).toEqual({ name: '', lat: 1, lng: 2 });
  });
  it('rejects coordinates out of range or written oddly', () => {
    for (const q of ['lat=91&lng=0', 'lat=0&lng=-181', 'lat=1e1&lng=0', 'lat=&lng=0', 'lat=0x1&lng=0', 'lat=Infinity&lng=0', 'lng=3']) expect(parsePoint(link(q))).toBeNull();
  });
  it('cuts names to 80 characters and keeps at most four places', () => {
    const p = new URLSearchParams();
    p.append('p', `1,2,${'x'.repeat(500)}`);
    for (let i = 0; i < 30; i++) p.append('p', `${i + 10},${i + 10},Place ${i}`);
    const out = parseCompare(p);
    expect(out).toHaveLength(4);
    expect(out[0].name).toHaveLength(80);
  });
  it('keeps commas inside a name', () => {
    expect(parseCompare(link('p=19.076,72.8777,Mumbai,%20India'))).toEqual([{ name: 'Mumbai, India', lat: 19.076, lng: 72.8777 }]);
  });
  it('never turns a script-tag name into markup', () => {
    const evil = '<script>alert(1)</script><img src=x onerror=alert(2)>';
    const [p] = parseCompare(link(`p=${encodeURIComponent(`10,20,${evil}`)}`));
    expect(p.name).not.toMatch(/[<>]/);
    expect(parsePoint(link(`lat=1&lng=2&name=${encodeURIComponent(evil)}`))!.name).not.toMatch(/[<>]/);
    // Even unfiltered, React renders a name as text: the brackets come out escaped.
    const html = renderToStaticMarkup(createElement('span', null, evil));
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(compareQuery([{ name: evil, lat: 1, lng: 2 }])).not.toMatch(/%3C|%3E/i);
    expect(cleanName('\u0000a\u001fb\u007f')).toBe('ab');
  });
  it('no screen injects HTML', () => {
    const root = resolve(__dirname, '..');
    const files = ['pages', 'components'].flatMap(d => readdirSync(join(root, d)).map(f => join(root, d, f))).concat(join(root, 'App.tsx'));
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/dangerouslySetInnerHTML|\.innerHTML\s*=|insertAdjacentHTML|document\.write/);
  });
});
