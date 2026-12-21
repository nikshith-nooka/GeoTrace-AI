// The About page's app help: 20 real questions about using GeoTrace, worded differently from the help entries,
// each labelled with the entry that answers it. Off-topic questions must get "not known", never a guess.
import { describe, expect, it } from 'vitest';
import { HELP, helpFor } from '../services/help';

const Q: [string, string][] = [
  ['Do I have to create an account to use this?', 'accounts'],
  ['How can I wipe everything GeoTrace stored?', 'your-data'],
  ['Can I use it on a plane with no internet?', 'offline'],
  ['How do I put GeoTrace on my phone home screen?', 'install'],
  ['Are these numbers from real sensors?', 'source'],
  ['Why does London say data probably missing?', 'missing'],
  ['Does my photo get uploaded when I check haze?', 'photo'],
  ['How accurate is the photo model?', 'photo-accuracy'],
  ['Is Ask a ChatGPT style AI?', 'ask'],
  ['How do I rename a saved place?', 'saved'],
  ['How can I change my home city?', 'home'],
  ['Can it notify me when the air gets bad?', 'alerts'],
  ['How do I share a comparison of two cities?', 'compare'],
  ['Which city has the cleanest air right now?', 'rankings'],
  ['Does GeoTrace track my location?', 'location'],
  ['Can I see last month trends for my city?', 'history'],
  ['How do I switch to dark mode?', 'settings'],
  ['Do I need to pay or get an API key?', 'cost'],
  ['Will my saved places sync to my laptop?', 'sync'],
  ['Where do I report a bug?', 'report'],
];
// Written after the tuning above and never tuned on: the honest score. Logged, held to a floor only.
const HELD_OUT: [string, string][] = [
  ['Is there a login page?', 'accounts'],
  ['How do I download a copy of my places?', 'your-data'],
  ['Does the app still open when I lose signal?', 'offline'],
  ['Can I add this as an app on Android?', 'install'],
  ['Why should I trust these AQI values?', 'source'],
  ['Is my sky picture sent to a server?', 'photo'],
  ['Can I write a note on a saved city?', 'saved'],
  ['How do I set the warning level?', 'alerts'],
  ['Is GeoTrace paid?', 'cost'],
  ['The 3D globe is very slow on my old laptop', 'map'],
];
const OFF_TOPIC = ['What is the capital of France?', 'Write me a poem about rain', 'Who won the cricket match yesterday?'];

describe('app help', () => {
  const right = Q.filter(([q, id]) => helpFor(q)?.id === id);
  it('answers the 20 app questions with the right entry', () => {
    console.log(`help accuracy: ${right.length}/${Q.length}`, Q.filter(([q, id]) => helpFor(q)?.id !== id).map(([q, id]) => `${q} -> ${helpFor(q)?.id ?? 'none'} (want ${id})`));
    expect(right.length).toBeGreaterThanOrEqual(18); // first run 17/20, 20/20 after tuning the entries
  });
  it('held-out questions (not tuned on)', () => {
    const ok = HELD_OUT.filter(([q, id]) => helpFor(q)?.id === id);
    console.log(`help held-out: ${ok.length}/${HELD_OUT.length}`, HELD_OUT.filter(([q, id]) => helpFor(q)?.id !== id).map(([q, id]) => `${q} -> ${helpFor(q)?.id ?? 'none'} (want ${id})`));
    expect(ok.length).toBeGreaterThanOrEqual(6);
  });
  it('turns away off-topic questions instead of guessing', () => {
    for (const q of OFF_TOPIC) expect(helpFor(q), q).toBeNull();
  });
  it('every labelled entry exists', () => {
    for (const [, id] of Q) expect(HELP.some(h => h.id === id), id).toBe(true);
  });
});
