import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AutoModel, AutoProcessor, RawImage } from '@huggingface/transformers';
import { describe as words, hazeProbability, pool, type HazeHead } from '../services/haze';

const head: HazeHead = JSON.parse(readFileSync(resolve(__dirname, '../public/models/haze-head.json'), 'utf8'));

describe('haze head maths', () => {
  it('pools the CLS token and the mean of the patch tokens', () => {
    // 3 tokens x 2 dims: CLS [1, 2], patches [3, 4] and [5, 6]
    expect(pool([1, 2, 3, 4, 5, 6], 3, 2)).toEqual([1, 2, 4, 5]);
  });
  it('is a logistic regression over 768 features', () => {
    expect(head.dim).toBe(768);
    expect(head.w).toHaveLength(768);
    expect(head.labels).toEqual(['clear', 'hazy']);
    expect(hazeProbability({ ...head, w: head.w.map(() => 0), b: 0 }, new Array(768).fill(1))).toBeCloseTo(0.5);
  });
});

describe('what the result says', () => {
  it('keeps the original fields and labels the score as an estimate', () => {
    const r = words(0.9);
    expect(Object.keys(r).sort()).toEqual(['insights', 'pollutant', 'predicted', 'recommendation', 'riskScore']);
    expect(r.riskScore).toBe(90);
    expect(r.predicted).toBe('hazy');
    expect(r.insights[0]).toMatch(/not a measurement/);
  });
  it('uses three plain-language bands', () => {
    expect(words(0.1).pollutant).toBe('No Visible Haze');
    expect(words(0.5).pollutant).toBe('Some Haze');
    expect(words(0.8).pollutant).toBe('Visible Haze');
    expect(words(0.1).recommendation).toMatch(/not always visible/);
  });
});

// Fixtures are test-split photos (never trained on), resized to 256 px:
// clear-sky.jpg: "Sky view at afternoon", CC0, https://commons.wikimedia.org/wiki/File:Sky_view_at_afternoon.jpg
// hazy-sky.jpg: "Wien, Kahlenberg, Stadt im Smog" by Dguendel, CC BY 4.0,
//   https://commons.wikimedia.org/wiki/File:Wien,_Kahlenberg,_Stadt_im_Smog.JPG
describe('the real model on two photos', () => {
  it('rates a smoggy skyline hazier than a clear blue sky', async () => {
    const processor = await AutoProcessor.from_pretrained('dinov2-small');
    const model = await AutoModel.from_pretrained('dinov2-small', { dtype: 'q8' });
    const score = async (f: string) => {
      const { last_hidden_state: h } = await model(await processor(await RawImage.read(resolve(__dirname, 'fixtures', f))));
      return hazeProbability(head, pool(h.data as Float32Array, h.dims[1], h.dims[2]));
    };
    const clear = await score('clear-sky.jpg'), hazy = await score('hazy-sky.jpg');
    expect(clear).toBeLessThan(0.35);
    expect(hazy).toBeGreaterThan(0.65);
  });
});
