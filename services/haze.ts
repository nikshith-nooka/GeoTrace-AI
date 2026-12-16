// Photo -> haze estimate, on the device.
// Features: DINOv2-small (public/models/dinov2-small) -> [CLS token, mean of patch tokens] = 768 numbers.
// Head: logistic regression (clear vs hazy) trained on those features by ml/train.py (public/models/haze-head.json).
// The result is an estimate from what the photo looks like, never a measured air quality value.

export interface HazeHead { dim: number; labels: ['clear', 'hazy']; w: number[]; b: number; version: string }

export interface PhotoResult {
  riskScore: number;        // 0-100: the model's probability that the photo shows hazy / polluted air, x100
  pollutant: string;        // what the photo shows, in plain words
  recommendation: string;
  insights: string[];
  predicted: 'clear' | 'hazy';
  features: number[];       // kept only for the optional feedback log
}

/** CLS token plus the mean of the patch tokens, from last_hidden_state [1, tokens, hidden]. */
export function pool(hidden: Float32Array | number[], tokens: number, size: number): number[] {
  const out = new Array(size * 2).fill(0);
  for (let j = 0; j < size; j++) out[j] = hidden[j];
  for (let t = 1; t < tokens; t++) for (let j = 0; j < size; j++) out[size + j] += hidden[t * size + j];
  for (let j = 0; j < size; j++) out[size + j] /= tokens - 1;
  return out;
}

export function hazeProbability(head: HazeHead, x: number[]): number {
  const z = head.w.reduce((acc, w, j) => acc + w * x[j], head.b);
  return 1 / (1 + Math.exp(-z));
}

/** The words shown for a haze probability. */
export function describe(p: number): Omit<PhotoResult, 'features'> {
  const riskScore = Math.round(p * 100);
  const sure = Math.round(Math.max(p, 1 - p) * 100);
  const common = [
    `Haze score ${riskScore}/100, estimated from the photo only. It is not a measurement.`,
    `How sure the check is: ${sure}%.`,
    'Fog, mist, thin cloud and sunsets can look like haze, and fine particles are not always visible.',
  ];
  if (p < 0.35) return { riskScore, predicted: 'clear', pollutant: 'No Visible Haze', insights: common,
    recommendation: 'The sky in this photo looks clear. Pollution is not always visible, so check the live AQI on the globe before a long run or ride.' };
  if (p < 0.65) return { riskScore, predicted: p < 0.5 ? 'clear' : 'hazy', pollutant: 'Some Haze', insights: common,
    recommendation: 'The photo shows some haze. It could be pollution, but mist or thin cloud look similar. Check the live AQI for your area before spending a long time outdoors.' };
  return { riskScore, predicted: 'hazy', pollutant: 'Visible Haze', insights: common,
    recommendation: 'The photo shows strong haze, which often comes with high fine particle pollution. Check the live AQI for your area; if it is high, keep outdoor activity short and consider a well-fitting N95 mask.' };
}

/** The model could not be downloaded or started; the photo itself was fine. */
export class ModelError extends Error { override name = 'ModelError'; }

let loaded: Promise<{ extract: (img: unknown) => Promise<number[]>; head: HazeHead }> | null = null;

function load() {
  loaded ??= (async () => {
    const { env } = await import('./runtime');
    const { AutoProcessor, AutoModel } = await import('@huggingface/transformers');
    const [processor, model, head] = await Promise.all([
      AutoProcessor.from_pretrained('dinov2-small'),
      AutoModel.from_pretrained('dinov2-small', { dtype: 'q8', device: 'wasm' }),
      fetch(`${env.localModelPath}haze-head.json`).then(r => r.json() as Promise<HazeHead>),
    ]);
    const extract = async (img: unknown) => {
      const inputs = await processor(img);
      const { last_hidden_state: h } = await model(inputs);
      const [, tokens, size] = h.dims as number[];
      return pool(h.data as Float32Array, tokens, size);
    };
    return { extract, head };
  })();
  loaded.catch(() => { loaded = null; });
  return loaded;
}

export async function analyzePhoto(file: Blob): Promise<PhotoResult> {
  const { RawImage } = await import('@huggingface/transformers');
  const photo = await RawImage.fromBlob(file); // read the photo first, so a failure after this is the model's
  const { extract, head } = await load().catch(() => { throw new ModelError(); });
  const features = await extract(photo);
  return { ...describe(hazeProbability(head, features)), features };
}
