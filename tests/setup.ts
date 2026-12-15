import 'fake-indexeddb/auto';
// Node builds of the same models the browser uses, so tests exercise the real embeddings.
import { resolve } from 'node:path';
import { env, pipeline } from '@huggingface/transformers';
import { setEmbedder } from '../services/textModel';

env.allowRemoteModels = false;
env.localModelPath = resolve(__dirname, '../public/models') + '/';
const extractor = pipeline('feature-extraction', 'minilm', { dtype: 'q8' });
setEmbedder(async texts => (await (await extractor)(texts, { pooling: 'mean', normalize: true })).tolist() as number[][]);

// A tiny localStorage for code that caches place names and the last place.
const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() { return store.size; },
};

// Saved public-service answers live in memory and IndexedDB: forget them after every test, as localStorage.clear() used to.
// Circuit breakers are closed again too, so one test's failing services do not affect the next.
import { afterEach } from 'vitest';
import { clearHttpCache, persisted } from '../services/http';
import { resetBreakers } from '../services/airData';
afterEach(async () => { clearHttpCache(); resetBreakers(); await persisted(); });
