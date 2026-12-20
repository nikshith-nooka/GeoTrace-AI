// Numbers on /about come straight from ml/reports (imported); the README must quote the same ones.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import metrics from '../ml/reports/metrics.json';
import chat from '../ml/reports/chat.json';
import head from '../public/models/haze-head.json';

const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

describe('model numbers match ml/reports', () => {
  it('metrics.json scores the head the app ships', () => expect(metrics.shipped_head).toBe(head.version));
  it('README quotes the photo check against both baselines', () => {
    for (const s of ['commons', 'sapid'] as const) {
      const t = metrics.test[s];
      const row = `| ${t.counts.clear + t.counts.hazy} | ${pct(t.majority.accuracy)} (F1 ${t.majority.macro_f1.toFixed(2)}) | ${pct(t.colour_stats.accuracy)} (F1 ${t.colour_stats.macro_f1.toFixed(2)}) | ${pct(t.shipped_head.accuracy)} (F1 ${t.shipped_head.macro_f1.toFixed(2)}) |`;
      expect(readme, s).toContain(row);
    }
  });
  it('README quotes the chat test score', () => expect(readme).toContain(`${(chat.test.top1 * 100).toFixed(1)}% (27/30)`));
});
