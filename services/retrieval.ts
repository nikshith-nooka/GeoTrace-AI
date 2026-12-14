// Small word TF-IDF index with cosine search, for matching short messages to written examples without a model.
const tokens = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}']+/gu)?.map(t => t.replace(/'/g, '')) ?? [];

export interface Index { idf: Map<string, number>; vecs: Map<string, number>[] }

function vector(text: string, idf: Map<string, number>): Map<string, number> {
  const tf = new Map<string, number>();
  for (const t of tokens(text)) if (idf.has(t)) tf.set(t, (tf.get(t) ?? 0) + 1);
  let norm = 0;
  for (const [t, n] of tf) { const w = (1 + Math.log(n)) * idf.get(t)!; tf.set(t, w); norm += w * w; }
  norm = Math.sqrt(norm) || 1;
  for (const [t, w] of tf) tf.set(t, w / norm);
  return tf;
}

export function buildIndex(docs: string[]): Index {
  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(tokens(d))) df.set(t, (df.get(t) ?? 0) + 1);
  const idf = new Map([...df].map(([t, n]) => [t, Math.log((1 + docs.length) / (1 + n)) + 1]));
  return { idf, vecs: docs.map(d => vector(d, idf)) };
}

/** Cosine similarity of the text to every document, in document order. */
export function search(index: Index, text: string): number[] {
  const q = vector(text, index.idf);
  return index.vecs.map(v => { let s = 0; for (const [t, w] of q) s += w * (v.get(t) ?? 0); return s; });
}
