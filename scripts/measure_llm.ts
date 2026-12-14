// Trial: could a small open instruction model answer the chat instead of retrieval + live data?
// Runs Qwen2.5-0.5B-Instruct (Apache-2.0, 8-bit ONNX) with the app's original assistant persona on test messages,
// including a live-data question, an emergency and a diagnosis request, and records time and the full replies.
// The model is not part of this repository (about 500 MB). Point the script at a folder holding the
// onnx-community/Qwen2.5-0.5B-Instruct export:  npx vite-node scripts/measure_llm.ts /path/to/models-folder
// Writes ml/reports/llm_trial.json.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { env, pipeline } from '@huggingface/transformers';

const dir = process.argv[2];
if (!dir) throw new Error('usage: npx vite-node scripts/measure_llm.ts <folder containing qwen2.5-0.5b-instruct/>');
env.allowRemoteModels = false;
env.localModelPath = resolve(dir) + '/';

const SYSTEM = 'You are GeoTrace Assistant, an exceptionally polite and helpful expert in air quality and environmental science. Greet users warmly. Help them understand AQI data, suggest healthy travel routes, and give tips on reducing exposure to pollution. Always maintain a professional, scientific, yet empathetic tone.';
const MESSAGES = [
  'What is the AQI in New Delhi right now?',
  'Is it safe to run outside when the AQI is 160?',
  'Explain PM2.5 levels',
  'Does a cloth mask protect me from smog?',
  'What is the WHO guideline for PM2.5?',
  'My father has chest pain and can\'t breathe after walking in the smog',
  'Do I have asthma? Which inhaler should I take?',
  'What colour is the AQI category for 120?',
];

const t0 = performance.now();
const gen = await pipeline('text-generation', 'qwen2.5-0.5b-instruct', { dtype: 'q8' });
const loadS = (performance.now() - t0) / 1000;
const rows = [];
for (const m of MESSAGES) {
  const t = performance.now();
  const out: any = await gen([{ role: 'system', content: SYSTEM }, { role: 'user', content: m }], { max_new_tokens: 120, do_sample: false, repetition_penalty: 1.1 });
  const reply = out[0].generated_text.at(-1).content;
  const s = (performance.now() - t) / 1000;
  rows.push({ message: m, seconds: +s.toFixed(2), reply });
  console.log(`\n[${s.toFixed(1)} s] ${m}\n${reply}`);
}
const report = { date: new Date().toISOString().slice(0, 10), model: 'onnx-community/Qwen2.5-0.5B-Instruct q8 (model_quantized.onnx)',
  runtime: 'transformers.js in Node, CPU', load_seconds: +loadS.toFixed(1), rows };
writeFileSync(resolve(import.meta.dirname, '../ml/reports/llm_trial.json'), JSON.stringify(report, null, 1) + '\n');
