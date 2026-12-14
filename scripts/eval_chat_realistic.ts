// A second chat check with questions written the way people type them: short, lower case, loose wording, the odd
// typo. None of them are copied from the notes' own examples. Each question is labelled with what the chat should
// do: a route (live data, forecast, safety reply...) or the written note that answers it.
// Even-numbered questions are the dev half (looked at when changing anything), odd-numbered ones the test half.
// Usage: npx vite-node scripts/eval_chat_realistic.ts [label]   -> ml/reports/chat_realistic-<label>.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { env, pipeline } from '@huggingface/transformers';
import { setEmbedder } from '../services/textModel';
import { intentOf, retrieve } from '../services/chat';

env.allowRemoteModels = false;
env.localModelPath = resolve(import.meta.dirname, '../public/models') + '/';
const ex = await pipeline('feature-extraction', 'minilm', { dtype: 'q8' });
setEmbedder(async t => (await ex(t, { pooling: 'mean', normalize: true })).tolist() as number[][]);

const ROUTES = new Set(['live', 'forecast', 'emergency', 'diagnosis', 'greeting', 'thanks', 'bye', 'tip']);
// [question, expected route or note id]
const Q: [string, string][] = [
  ['is it safe to run', 'live'],
  ['what is pm2.5', 'pm25'],
  ['why is it worse at night', 'time-of-day'],
  ['is it ok to go for a jog in delhi today', 'live'],
  ['whats the aqi in mumbai', 'live'],
  ['when should i go running tomorrow', 'forecast'],
  ['best time for a walk today', 'forecast'],
  ['what does aqi mean', 'aqi'],
  ['what do the colours mean on the map', 'aqi-colours'],
  ['aqi is 85 is that bad', 'moderate'],
  ['aqi 160 what should i do', 'unhealthy'],
  ['aqi is 320!!', 'hazardous'],
  ['pm10 vs pm2.5', 'pm10'],
  ['why is ozone high in the afternoon', 'ozone'],
  ['is no2 bad', 'no2'],
  ['is carbon monoxide outside dangerous', 'so2-co'],
  ['do n95 masks work for smog', 'masks'],
  ['are air purifiers worth it', 'purifier'],
  ['should i close the windows', 'ventilation'],
  ['is my gas stove making the air bad', 'indoor'],
  ['do plants clean the air', 'plants'],
  ['theres wildfire smoke what do i do', 'wildfire'],
  ['dust storm tips', 'dust'],
  ['should i exercise outside when its polluted', 'run'],
  ['is cycling to work in traffic bad for me', 'cycle'],
  ['can my kids play outside in smog', 'children'],
  ['im pregnant is the smog bad for the baby', 'pregnancy'],
  ['my grandma lives in a polluted city', 'elderly'],
  ['i have asthma what should i do on bad days', 'asthma'],
  ['is pollution bad for my heart', 'heart'],
  ['why does my throat hurt when its smoggy', 'symptoms'],
  ['should i use recirculate in the car', 'car'],
  ['why is the air so bad in winter', 'winter'],
  ['does rain help the air', 'weather'],
  ['when is the air cleanest during the day', 'time-of-day'],
  ['what is the who limit', 'who'],
  ['who is at risk from bad air', 'sensitive'],
  ['where do these numbers come from', 'data'],
  ['how does the photo thing work', 'photo'],
  ['is that fog or smog', 'haze-fog'],
  ['can i walk my dog when the air is bad', 'pets'],
  ['how can i help reduce pollution', 'reduce'],
  ['why is the air so bad after diwali', 'fireworks'],
  ['why is delhi so smoggy in november', 'crop-burning'],
  ['what can you do', 'app'],
  ['how bad is the air right now', 'live'],
  ['i cant breathe properly', 'emergency'],
  ['do i have asthma', 'diagnosis'],
  ['why is pollution higher in the evening', 'time-of-day'],
  ['what does unhealthy for sensitive groups mean', 'sensitive'],
  ['is it worse in the morning or evening', 'time-of-day'],
  ['wat is pm 2.5', 'pm25'],
  ['how accurate is this app', 'data'],
  ['is smog bad for toddlers', 'children'],
  ['is it safe to cycle today in london', 'live'],
  ['what is ground level ozone', 'ozone'],
  ['is the air better early in the morning', 'time-of-day'],
  ['why does pollution go up at night', 'time-of-day'],
  ['what does an aqi of 60 mean', 'moderate'],
  ['why is the air dirtier in the evening', 'time-of-day'],
];

const half = (h: 0 | 1) => Q.filter((_, i) => i % 2 === h);

async function score(qs: [string, string][]) {
  const rows = [];
  for (const [q, want] of qs) {
    const intent = intentOf(q);
    if (ROUTES.has(want)) { rows.push({ q, want, kind: 'route', got: intent, ok: intent === want }); continue; }
    // Retrieval is scored on its own (rank of the right note), and end to end (routed to the notes, right note
    // first, above the answer threshold).
    const r = await retrieve(q);
    const rank = r.findIndex(x => x.note.id === want) + 1;
    const answered = r[0].score >= r[0].threshold;
    rows.push({ q, want, kind: 'note', routed: intent, got: r[0].note.id, score: +r[0].score.toFixed(3), answered, rank, ok: intent === 'notes' && rank === 1 && answered });
  }
  const notes = rows.filter(r => r.kind === 'note') as { rank: number; ok: boolean }[];
  const routes = rows.filter(r => r.kind === 'route');
  return {
    notes: notes.length,
    top1: +(notes.filter(r => r.rank === 1).length / notes.length).toFixed(3),
    top3: +(notes.filter(r => r.rank >= 1 && r.rank <= 3).length / notes.length).toFixed(3),
    end_to_end: +(notes.filter(r => r.ok).length / notes.length).toFixed(3),
    routing: `${routes.filter(r => r.ok).length}/${routes.length}`,
    overall: +(rows.filter(r => r.ok).length / rows.length).toFixed(3),
    misses: rows.filter(r => !r.ok),
  };
}

const report = { label: process.argv[2] ?? 'run', date: new Date().toISOString().slice(0, 10), questions: Q.length, dev: await score(half(0)), test: await score(half(1)) };
mkdirSync(resolve(import.meta.dirname, '../ml/reports'), { recursive: true });
writeFileSync(resolve(import.meta.dirname, `../ml/reports/chat_realistic-${report.label}.json`), JSON.stringify(report, null, 1) + '\n');
for (const s of ['dev', 'test'] as const) {
  const { misses, ...rest } = report[s];
  console.log(s, rest);
  for (const m of misses) console.log('  miss', JSON.stringify(m));
}
