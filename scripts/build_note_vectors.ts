// Works out the MiniLM vectors of every note example once, so the chat does not compute them on the device.
// Run after changing data/notes.ts (tests/noteVectors.test.ts fails while the file is out of date).
// Usage: npx vite-node scripts/build_note_vectors.ts   -> public/models/note-vectors.json
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { env, pipeline } from '@huggingface/transformers';
import { DOCS } from '../services/chat';

env.allowRemoteModels = false;
env.localModelPath = resolve(import.meta.dirname, '../public/models') + '/';
const ex = await pipeline('feature-extraction', 'minilm', { dtype: 'q8' });
const texts = DOCS.map(d => d.text);
// One at a time, so no padding from a batch changes a vector.
const vectors: number[][] = [];
for (const t of texts) vectors.push(((await ex([t], { pooling: 'mean', normalize: true })).tolist() as number[][])[0]);
const out = { model: 'all-MiniLM-L6-v2 q8', texts, vectors: vectors.map(v => v.map(x => Math.round(x * 1e5) / 1e5)) };
writeFileSync(resolve(import.meta.dirname, '../public/models/note-vectors.json'), JSON.stringify(out));
console.log(`${texts.length} vectors of ${vectors[0].length}`);
