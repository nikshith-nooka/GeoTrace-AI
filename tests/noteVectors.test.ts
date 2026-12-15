import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DOCS } from '../services/chat';
import { cosine, embed } from '../services/textModel';

const file = JSON.parse(readFileSync(resolve(__dirname, '../public/models/note-vectors.json'), 'utf8')) as { texts: string[]; vectors: number[][] };

describe('the notes vectors shipped with the app', () => {
  it('cover every note example, in order (rerun scripts/build_note_vectors.ts after editing the notes)', () => {
    expect(file.texts).toEqual(DOCS.map(d => d.text));
    expect(file.vectors.every(v => v.length === 384)).toBe(true);
  });
  it('match what the model works out on the device', async () => {
    const [live] = await embed([file.texts[5]]);
    // int8 kernels differ slightly by CPU (0.9999 on Apple Silicon, 0.994 on the Linux CI runner)
    expect(cosine(live, file.vectors[5])).toBeGreaterThan(0.99);
    const nearest = file.vectors.map(v => cosine(live, v)).reduce((best, c, i, all) => (c > all[best] ? i : best), 0);
    expect(nearest).toBe(5);
  });
});
