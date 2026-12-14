// Extract DINOv2-small features for every photo in ml/data/labels.csv with the same library, model file and
// pooling the app uses in the browser (services/haze.ts), so the trained heads see exactly what the app sees.
// Output: ml/data/features.f32 (rows x 768 float32, labels.csv order) and ml/data/features.json (row count, dim).
// Usage: node scripts/extract_features.ts
import { readFileSync, writeFileSync, openSync, writeSync, closeSync } from 'node:fs';
import { resolve } from 'node:path';
import { env, AutoProcessor, AutoModel, RawImage } from '@huggingface/transformers';
import { pool } from '../services/haze.ts';

const root = resolve(import.meta.dirname, '..');
env.allowRemoteModels = false;
env.localModelPath = resolve(root, 'public/models') + '/';

const lines = readFileSync(resolve(root, 'ml/data/labels.csv'), 'utf8').trim().split(/\r?\n/).slice(1);
const paths = lines.map(l => l.split(',').at(-1)!);
const processor = await AutoProcessor.from_pretrained('dinov2-small');
const model = await AutoModel.from_pretrained('dinov2-small', { dtype: 'q8' });

const fd = openSync(resolve(root, 'ml/data/features.f32'), 'w');
const t0 = Date.now();
let dim = 0;
for (let i = 0; i < paths.length; i++) {
  const inputs = await processor(await RawImage.read(resolve(root, paths[i])));
  const { last_hidden_state: h } = await model(inputs);
  const [, tokens, size] = h.dims;
  const f = Float32Array.from(pool(h.data, tokens, size));
  dim = f.length;
  writeSync(fd, Buffer.from(f.buffer));
  if (i % 200 === 0) console.log(`${i}/${paths.length}  ${((Date.now() - t0) / (i + 1)).toFixed(1)} ms/photo`);
}
closeSync(fd);
writeFileSync(resolve(root, 'ml/data/features.json'), JSON.stringify({ rows: paths.length, dim }) + '\n');
console.log(`done: ${paths.length} photos, ${dim} dims, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
