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
    expect(cosine(live, file.vectors[5])).toBeGreaterThan(0.999);
  });
});
