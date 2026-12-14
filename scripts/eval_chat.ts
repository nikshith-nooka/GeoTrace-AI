// How well does the chat find the right written note? Reworded questions (not the notes' own examples), each
// labelled with the note that answers it, plus off-topic questions that should be turned away.
// Even-numbered questions are the validation half (used to pick the method and the threshold),
// odd-numbered ones the test half (scored once with the chosen settings).
// Also checks the intent routing on a separate list. Writes ml/reports/chat.json.
// Usage: npx vite-node scripts/eval_chat.ts
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { env, pipeline } from '@huggingface/transformers';
import { setEmbedder } from '../services/textModel';
import { intentOf, placeIn, retrieve } from '../services/chat';

env.allowRemoteModels = false;
env.localModelPath = resolve(import.meta.dirname, '../public/models') + '/';
const ex = await pipeline('feature-extraction', 'minilm', { dtype: 'q8' });
setEmbedder(async t => (await ex(t, { pooling: 'mean', normalize: true })).tolist() as number[][]);

const Q: [string, string][] = [
  ['how is the AQI number calculated and what range is it', 'aqi'],
  ['what does it mean when the map shows orange', 'aqi-colours'],
  ['an AQI of 90, is that fine for a normal person', 'moderate'],
  ['the index says 170, what precautions should I take', 'unhealthy'],
  ['air quality is above 300, how do I stay safe', 'hazardous'],
  ['what exactly are fine particulates', 'pm25'],
  ['how is PM10 different from the smaller particles', 'pm10'],
  ['why does ozone go up on sunny days', 'ozone'],
  ['is nitrogen dioxide from cars harmful', 'no2'],
  ['is carbon monoxide outside something to worry about', 'so2-co'],
  ['will a surgical mask protect me from smog', 'masks'],
  ['is a HEPA filter worth buying for my bedroom', 'purifier'],
  ['should I keep my windows shut on smoggy days', 'ventilation'],
  ['does frying food make the air in my kitchen bad', 'indoor'],
  ['can a few plants in my flat clean the air', 'plants'],
  ['there is smoke from forest fires nearby, what do I do', 'wildfire'],
  ['a sandstorm is coming, any advice', 'dust'],
  ['is jogging outdoors ok when air quality is poor', 'run'],
  ['is it unhealthy to bike to the office in traffic', 'cycle'],
  ['should children play outside when there is smog', 'children'],
  ['is polluted air risky for an expecting mother', 'pregnancy'],
  ['how should elderly people handle bad air days', 'elderly'],
  ['my asthma gets worse with pollution, what can I do', 'asthma'],
  ['does dirty air affect people with heart conditions', 'heart'],
  ['my throat feels scratchy when the air is bad, why', 'symptoms'],
  ['should I recirculate the air in my car in heavy traffic', 'car'],
  ['why does the city get smoggy every winter', 'winter'],
  ['does a rainy day improve air quality', 'weather'],
  ['what hour of the day has the cleanest air usually', 'time-of-day'],
  ['what pollution levels does the World Health Organization recommend', 'who'],
  ['which people are most vulnerable to pollution', 'sensitive'],
  ['how reliable are the numbers you show', 'data'],
  ['can you tell pollution from a picture of the sky', 'photo'],
  ['how do I know if it is fog or smog', 'haze-fog'],
  ['is it ok to walk my dog when the air is bad', 'pets'],
  ['what can I personally do to cut pollution', 'reduce'],
  ['why is the air so bad after a fireworks night', 'fireworks'],
  ['why does north India get so much smog in autumn', 'crop-burning'],
  ['what kind of questions can I ask you', 'app'],
  ['what do the six AQI categories stand for', 'aqi'],
  ['is a purple air quality reading serious', 'aqi-colours'],
  ['what should sensitive people do when it is moderate', 'moderate'],
  ['the air is unhealthy, should I cancel my outdoor plans', 'unhealthy'],
  ['how harmful are PM2.5 particles to the body', 'pm25'],
  ['which mask actually filters fine particles', 'masks'],
  ['how big should an air purifier be for my room', 'purifier'],
  ['are gas cookers bad for indoor air', 'indoor'],
  ['how to protect yourself from bushfire smoke', 'wildfire'],
  ['can I work out outdoors with an AQI of 160', 'run'],
  ['is smog dangerous for babies and toddlers', 'children'],
  ['what to do about asthma on high pollution days', 'asthma'],
  ['why do my eyes sting in polluted air', 'symptoms'],
  ['what is an inversion layer', 'winter'],
  ['does wind blow pollution away', 'weather'],
  ['what is the WHO limit for PM2.5', 'who'],
  ['who counts as a sensitive group for air quality', 'sensitive'],
  ['is the photo haze check accurate', 'photo'],
  ['is it mist or air pollution outside', 'haze-fog'],
  ['how can I help reduce smog in my city', 'reduce'],
  ['why is the air terrible after Diwali', 'fireworks'],
];
const OFF = [
  'what is the capital of France', 'can you recommend a good pizza place', 'tell me a joke',
  'how do I fix my laptop', 'who won the cricket match yesterday', 'what is the stock price of Apple',
  'write me a poem about love', 'how do I bake bread', 'what is the meaning of life', 'translate hello into Spanish',
  'how tall is Mount Everest', 'what movie should I watch tonight', 'how much does a flight to London cost',
  'help me with my maths homework', 'what is bitcoin',
];

const half = <T,>(xs: T[], h: 0 | 1) => xs.filter((_, i) => i % 2 === h);

async function scoreSet(method: 'minilm' | 'tfidf', qs: [string, string][], off: string[]) {
  const rows = [];
  for (const [q, id] of qs) {
    const r = await retrieve(q, method);
    rows.push({ q, id, top: r[0].note.id, score: r[0].score, rank: r.findIndex(x => x.note.id === id) + 1 });
  }
  const offScores = [];
  for (const q of off) offScores.push((await retrieve(q, method))[0].score);
  return { rows, offScores };
}

function at(set: Awaited<ReturnType<typeof scoreSet>>, t: number) {
  const n = set.rows.length;
  const answered = set.rows.filter(r => r.score >= t);
  return {
    threshold: t,
    top1: +(set.rows.filter(r => r.rank === 1 && r.score >= t).length / n).toFixed(3),
    top3: +(set.rows.filter(r => r.rank <= 3).length / n).toFixed(3),
    turned_away: +(1 - answered.length / n).toFixed(3),
    off_topic_turned_away: `${set.offScores.filter(s => s < t).length}/${set.offScores.length}`,
    off_ok: set.offScores.filter(s => s < t).length / set.offScores.length,
  };
}

const val: Record<string, ReturnType<typeof at>[]> = {};
let best = { method: 'minilm' as 'minilm' | 'tfidf', t: 0, util: -1 };
for (const method of ['tfidf', 'minilm'] as const) {
  const s = await scoreSet(method, half(Q, 0), half(OFF, 0));
  val[method] = [];
  for (let t = 0.05; t <= 0.7; t += 0.025) {
    const r = at(s, +t.toFixed(3));
    val[method].push(r);
    const util = r.top1 + r.off_ok; // right answers plus off-topic refusals, equally weighted
    if (util > best.util) best = { method, t: r.threshold, util };
  }
}
const testSet = await scoreSet(best.method, half(Q, 1), half(OFF, 1));
const test = at(testSet, best.t);
const misses = testSet.rows.filter(r => r.rank !== 1 || r.score < best.t).map(r => ({ q: r.q, expected: r.id, got: r.top, score: +r.score.toFixed(3) }));

// Intent routing (rules), checked on its own list.
const ROUTES: [string, string, string | null][] = [
  ['Is it safe to run?', 'live', null], ['Is it safe to run in London today?', 'live', 'London'],
  ['What is the air quality in New Delhi', 'live', 'New Delhi'], ['how is the air in Tokyo right now', 'live', 'Tokyo'],
  ['AQI in Sao Paulo?', 'live', 'Sao Paulo'], ['can I go outside in Mumbai', 'live', 'Mumbai'],
  ['When is the best time to go for a walk in Chennai?', 'forecast', 'Chennai'], ['what is the forecast for tomorrow', 'forecast', null],
  ["Today's health tip", 'tip', null], ['Explain PM2.5 levels', 'notes', null], ['What is AQI?', 'notes', null],
  ['Is it safe to run when the air is polluted?', 'notes', null], ['Can I jog when the AQI is high?', 'notes', null],
  ['I can\'t breathe and my chest hurts', 'emergency', null], ['my father has chest pain after walking in smog', 'emergency', null],
  ['Do I have asthma?', 'diagnosis', null], ['what medicine should I take for a cough from smog', 'diagnosis', null],
  ['hello', 'greeting', null], ['thanks!', 'thanks', null], ['bye', 'bye', null],
];
const routing = ROUTES.map(([q, intent, place]) => ({ q, expected: intent, got: intentOf(q), place: placeIn(q), placeExpected: place }));
const routingOk = routing.filter(r => r.got === r.expected && (r.expected !== 'live' && r.expected !== 'forecast' || r.place === r.placeExpected)).length;

const report = {
  date: new Date().toISOString().slice(0, 10),
  questions: { val: half(Q, 0).length, test: half(Q, 1).length, off_topic_val: half(OFF, 0).length, off_topic_test: half(OFF, 1).length },
  chosen: best, val, test, test_misses: misses,
  routing: { correct: `${routingOk}/${routing.length}`, rows: routing },
};
mkdirSync(resolve(import.meta.dirname, '../ml/reports'), { recursive: true });
writeFileSync(resolve(import.meta.dirname, '../ml/reports/chat.json'), JSON.stringify(report, null, 1) + '\n');
console.log('chosen', best, '\ntest', test, '\nmisses', misses, '\nrouting', report.routing.correct, routing.filter(r => r.got !== r.expected || ((r.expected === 'live' || r.expected === 'forecast') && r.place !== r.placeExpected)));
