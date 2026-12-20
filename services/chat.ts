// The clean-air chat, on the device. How a message is answered:
//   1. Safety first: breathing trouble or chest pain gets the emergency reply; asking for a diagnosis or
//      medicine advice gets general guidance and "please see a doctor".
//   2. Greetings, thanks, goodbyes and "today's tip" get short replies.
//   3. Questions about the air right now ("Is it safe to run in London?") or the best time to go out use live
//      data for the named place, or the last place looked at on the globe (default New Delhi).
//   4. Anything else is matched to the closest written note (data/notes.ts) with MiniLM sentence embeddings,
//      or word TF-IDF if the model cannot load. Below the threshold the reply is a polite "not my area".
// Method and thresholds were chosen on the validation half of scripts/eval_chat.ts (see MODEL_CARD_CHAT.md).
import { BYE, EMERGENCY, GREETING, NO_DIAGNOSIS, NOT_SURE, NOTES, THANKS, TIPS, type Note } from '../data/notes';
import { band, category, modelGap } from './aqi';
import { fetchAir, NetworkError } from './airData';
import { next24, SOURCE_NOTE } from './airReport';
import { buildIndex, search } from './retrieval';
import { timeAgo } from './http';
import { cosine, embed, remember } from './textModel';

export const NOTE_THRESHOLD = 0.3; // MiniLM cosine, chosen on validation (scripts/eval_chat.ts)
export const TFIDF_THRESHOLD = 0.525; // best TF-IDF threshold on the same validation half; used only if the model cannot load

export const DOCS = NOTES.flatMap(n => n.examples.map(text => ({ note: n, text })));

// The notes' vectors are worked out ahead of time (scripts/build_note_vectors.ts) and stored with the model, so the
// first question only needs the question itself worked out. Browser only; in Node the model computes them.
let noteVectors: Promise<void> | null = null;
const loadNoteVectors = () => (noteVectors ??= typeof window === 'undefined' ? Promise.resolve() : fetch(`${import.meta.env.BASE_URL}models/note-vectors.json`)
  .then(r => r.json())
  .then((v: { texts?: unknown; vectors?: unknown }) => { if (Array.isArray(v.texts) && Array.isArray(v.vectors)) remember(v.texts as string[], v.vectors as number[][]); })
  .catch(() => { /* the model works them out instead */ }));
let tfidf: ReturnType<typeof buildIndex> | null = null;

export type Intent = 'emergency' | 'diagnosis' | 'greeting' | 'thanks' | 'bye' | 'tip' | 'live' | 'forecast' | 'notes';

const LIVE = /\b(air quality|aqi|pollution level|how('s| is) the air|air (like|today|now|right now)|is the air|safe to (run|jog|walk|cycle|bike|exercise|go out(side)?|play|work out)|(can|should) i (run|jog|walk|cycle|exercise|go out(side)?|play|work out)|smog (today|now|in))\b/;
// "Is it ok to go for a jog", "fine to take the kids to the park": an outdoor plan asked about as a yes or no.
const OUTDOOR_PLAN = /\b(ok|okay|fine|safe|alright|all right|a good idea|good) (to|for) (go |head |take [a-z ]{1,20} )?(out )?(for |to )?(a |the )?(run|jog|walk|ride|cycle|bike ride|bike|exercise|workout|work out|play|swim|park|outside|outdoors)\b/;
const FORECAST = /\b(best time|cleanest (time|hour)|when (should|can|is it (safe|best|good)) |forecast|tomorrow|later today|tonight)\b/;

// Signs that need an ambulance. A missed one is far worse than an extra warning, so the lists are wide.
const EMERGENCY_SIGN = /\b(can'?t|cannot|can not|unable to|struggl\w* (to|for)|hard to|difficult to|difficulty|trouble|barely|hardly|fight\w* (to|for)) (\w+ ){0,3}breath|\b(stopped|not|isn'?t|aren'?t) breathing|\bchest pain|\bpains? in (my|his|her|their|the) chest|\blips? (\w+ ){0,3}(blue|grey|gray|purple)|\bblue lips|\b(faint|fainting|passed out|collapse|unconscious|unresponsive|ambulance|(not|isn'?t|won'?t) respond)|\bblue around|\b(lips?|fingers|face|skin) (\w+ ){0,2}blue|\bthroat (is |feels )?(\w+ )?(clos|swell|swollen)|\b(cough|vomit|spit)\w* (up )?blood|\b(won'?t|can'?t) (get|wake) up|\bget(ting)? (any |enough )?air\b|\b(inhaled|breathed in) (\w+ )?(smoke|fumes|gas)|\b(i'?m|i am|he'?s|he is|she'?s|she is) dying\b|\binhaler (is |does )?(not|isn'?t|doesn'?t|won'?t) (help|work)/;
// These words also turn up in general questions ("does smog cause asthma attacks?"), which the notes answer.
const EMERGENCY_WORD = /\bcarbon monoxide (\w+ )?(alarm|leak|poison)|\b(asthma|heart) attack|\bshort(ness)? of breath|\bout of breath\b|\bbreathless|\bgasping|\bsuffocat|\bchok(e|es|ing)\b|\bchest (\w+ ){0,3}(tight|hurt|heavy|ach|burn)|\btight(ness)? (in (my|his|her|their|the) )?chest|\bwheez\w* (\w+ )?(bad|a lot|heavily|and can)|\b(can'?t|won'?t) stop (cough|wheez)|\bon my chest|\bchest pressure|\b(pressure|crushing|squeezing) (\w+ )?in (my|his|her|the) chest|\b(my|his|her) asthma is (\w+ )?(bad|worse)|\bgrunting|\bbreathing (\w+ ){0,3}(hard|bad|difficult|worse|painful)|\blungs are|\bribs\b|\b(can'?t|barely|hardly) (talk|speak)|\bheart is (racing|pounding)/;
const GENERAL_QUESTION = /^(does|do|can|could|will|is|are|why|what|which|how|who)\b/;
const SOMEONE = /\b(i'?m|i am|i have|i feel|i've|i'?m having|my|he|she|he's|she's|someone|help)\b/;

export function intentOf(message: string): Intent {
  const m = message.toLowerCase().replace(/[\u2018\u2019]/g, "'").trim(); // phones type a curly apostrophe
  if (EMERGENCY_SIGN.test(m) || (EMERGENCY_WORD.test(m) && (!GENERAL_QUESTION.test(m) || SOMEONE.test(m)))) return 'emergency';
  if (/\b(do i have|have i got|am i getting|could i have|diagnos|is (it|this) (asthma|copd|bronchitis|an infection))\b|\b(medicine|medication|meds\b|inhaler dose|dosage|dose\b|prescri|antibiotic|steroid|which (pill|tablet|drug))/.test(m)) return 'diagnosis';
  if (m.length < 30 && /^(hi|hey|hello|hiya|good (morning|afternoon|evening)|namaste)\b/.test(m)) return 'greeting';
  if (m.length < 40 && /^(thanks|thank you|thx|ty|cheers|great,? thanks)\b/.test(m)) return 'thanks';
  if (m.length < 30 && /^(bye|goodbye|see you|good night)\b/.test(m)) return 'bye';
  if (/\b(health tip|tip (for|of) (the day|today)|today'?s (health )?tip|give me a tip)\b/.test(m)) return 'tip';
  if (FORECAST.test(m) && !/\bwhat does\b|\bhow (does|do|accurate)\b/.test(m)) return 'forecast';
  // General questions mention the air but ask about it in general: "why...", "usually", a given AQI value
  // ("aqi 160, what should I do"), or the time of day ("is it worse in the evening").
  const general = /\b(what is|what does|what are|explain|mean|meaning|why|usually|typically|in general)\b|\b(when|if|with) (the )?(air|aqi|pollution|smog)\b|\bpolluted\b|\bbad air\b/.test(m)
    || /\baqi (is |of |at |reads )?\d+|\b\d+ aqi\b/.test(m)
    || /\b(better|worse|cleaner|dirtier|higher|lower|cleanest|worst)\b.*\b(morning|evening|night|afternoon|during the day)\b/.test(m);
  if ((LIVE.test(m) || OUTDOOR_PLAN.test(m)) && (!general || placeIn(message))) return 'live';
  return 'notes';
}

/** "Is it safe to run in New York today?" -> "New York". */
export function placeIn(message: string): string | null {
  // Greedy prefix: take the last "in/at/for ..." ("best time for a walk in Chennai" -> "Chennai").
  const m = message.replace(/[?!.]+$/, '').match(/^.*\b(?:in|at|for|near|around)\s+([A-Za-z][A-Za-z .,'-]{1,50})$/i);
  if (!m) return null;
  const place = m[1].replace(/\b(today|now|right now|tonight|tomorrow|this (morning|afternoon|evening|week))\b/gi, '').replace(/[ ,]+$/, '').trim();
  // "for a run when the air is bad" is an activity and a condition, not a place.
  if (/^(a|an)\s|\b(when|if|while|because|with)\b/i.test(place)) return null;
  return place && !/^(the (morning|afternoon|evening|night|day)|night|(the )?(winter|summer|autumn|fall|spring|monsoon)|my area|here|my city)$/i.test(place) ? place : null;
}

/**
 * Spells out abbreviations the matcher reads as ordinary words: "the who limit" is the World Health Organization,
 * not the question word; "epa" is the US Environmental Protection Agency. The question word "who" is left alone.
 */
export function expandAbbreviations(message: string): string {
  return message
    .replace(/\b(the|a|an|per|by|from) who\b|\bwho(?='?s? (limit|guideline|level|standard|recommend|value|target))/gi, (w, pre) => `${pre ? `${pre} ` : ''}World Health Organization (WHO)`)
    .replace(/\bepa\b/gi, 'US Environmental Protection Agency (EPA)');
}

/** The closest notes for a message, best first, with their similarity. */
export async function retrieve(message: string, method: 'minilm' | 'tfidf' = 'minilm'): Promise<{ note: Note; score: number; threshold: number }[]> {
  let scores: number[] | null = null;
  let threshold = NOTE_THRESHOLD;
  if (method === 'minilm') {
    try {
      await loadNoteVectors();
      const [q, ...docs] = await embed([expandAbbreviations(message), ...DOCS.map(d => d.text)]);
      scores = docs.map(d => cosine(q, d));
    } catch { /* fall back to TF-IDF below */ }
  }
  if (!scores) {
    tfidf ??= buildIndex(DOCS.map(d => d.text));
    scores = search(tfidf, expandAbbreviations(message));
    threshold = TFIDF_THRESHOLD;
  }
  const best = new Map<Note, number>();
  scores.forEach((s, i) => best.set(DOCS[i].note, Math.max(best.get(DOCS[i].note) ?? -1, s)));
  return [...best].map(([note, score]) => ({ note, score, threshold })).sort((a, b) => b.score - a.score);
}

async function whereFor(message: string) {
  const { geocodeLocation, lastPlace } = await import('./geoService');
  const named = placeIn(message);
  if (!named) return lastPlace();
  const g = await geocodeLocation(named);
  return { name: g.foundLocationName, lat: g.lat, lng: g.lng };
}

/** Said when the answer is an older saved copy because the live service could not be reached. */
const savedNote = (air: { stale: boolean; fetchedAt: number }) =>
  air.stale ? ` This is the last saved reading, from ${timeAgo(air.fetchedAt)}, because the live service could not be reached.` : '';

const offlineReply = (e: unknown) =>
  `${e instanceof NetworkError ? e.message : 'I could not find that place. Try a city name, like "air quality in Mumbai".'} Meanwhile, a general tip: ${TIPS[new Date().getDate() % TIPS.length]}`;

// The same rule as the dashboard: every main pollutant read 0, so the model's data is probably missing and no AQI,
// advice or forecast is given (an AQI built from those zeros would look like perfectly clean air).
const missingReply = (name: string, air: Parameters<typeof savedNote>[0]) =>
  `The air model returned 0 for every pollutant in ${name} right now. That usually means its data is missing, not that the air is perfectly clean, so I will not give an AQI or advice for it. Try again later or ask about a nearby place.${savedNote(air)} ${SOURCE_NOTE}`;

async function liveReply(message: string): Promise<string> {
  try {
    const place = await whereFor(message);
    const air = await fetchAir(place.lat, place.lng);
    if (modelGap(air.current)) return missingReply(place.name, air);
    const aqi = Math.round(air.current.us_aqi!);
    const b = band(aqi);
    const { best } = next24(air);
    const later = best.time && best.aqi < aqi ? ` It should be cleaner around ${best.time} (AQI ${best.aqi}).` : '';
    return `Right now in ${place.name} the US AQI is ${aqi} (${b.name}). ${b.meaning} ${b.advice}${later}${savedNote(air)} ${SOURCE_NOTE}`;
  } catch (e) {
    return offlineReply(e);
  }
}

async function forecastReply(message: string): Promise<string> {
  try {
    const place = await whereFor(message);
    const air = await fetchAir(place.lat, place.lng);
    if (modelGap(air.current)) return missingReply(place.name, air);
    const { best, worst } = next24(air);
    if (!best.time) return `The air model has no forecast for ${place.name} right now, so I cannot say when the air will be cleanest. Try again later.${savedNote(air)} ${SOURCE_NOTE}`;
    return `For ${place.name} over the next 24 hours, the cleanest air looks like around ${best.time} (AQI ${best.aqi}, ${category(best.aqi)}) and the worst around ${worst.time} (AQI ${worst.aqi}, ${category(worst.aqi)}). Plan outdoor exercise for the cleaner hours.${savedNote(air)} ${SOURCE_NOTE}`;
  } catch (e) {
    return offlineReply(e);
  }
}

/**
 * "What does an AQI of 60 mean?": a question about one AQI value goes to the note for its band, because the
 * sentence matcher sees "AQI" and "mean" and picks the general AQI note. Only for Moderate, Unhealthy and above,
 * which have their own notes; other values are left to the matcher (the general note covers the whole scale).
 */
export function bandNoteFor(message: string): Note | null {
  const m = message.toLowerCase();
  const v = m.match(/\baqi (?:is |of |at |reads |level (?:of )?)?(\d{1,3})\b|\b(\d{1,3}) (?:us )?aqi\b/);
  if (!v || !/\b(mean|means|meaning|what does|what is|is (it|that|this) (bad|ok|okay|safe|good)|should i worry)\b/.test(m)) return null;
  const aqi = Number(v[1] ?? v[2]);
  const id = aqi >= 51 && aqi <= 100 ? 'moderate' : aqi >= 151 && aqi <= 200 ? 'unhealthy' : aqi > 200 && aqi <= 500 ? 'hazardous' : null;
  return id ? NOTES.find(n => n.id === id) ?? null : null;
}

/** Where an answer came from, shown under every reply. No language model is used anywhere. */
export const SOURCES = {
  rules: 'Written rules',
  live: 'Live data (Open-Meteo) with written rules',
  encoder: 'Pretrained encoder (MiniLM) matched to a written note',
  tfidf: 'Word matching (TF-IDF) to a written note',
} as const;
export type Source = keyof typeof SOURCES;

export async function answer(message: string): Promise<{ text: string; source: Source }> {
  switch (intentOf(message)) {
    case 'emergency': return { text: EMERGENCY, source: 'rules' };
    case 'diagnosis': return { text: NO_DIAGNOSIS, source: 'rules' };
    case 'greeting': return { text: GREETING, source: 'rules' };
    case 'thanks': return { text: THANKS, source: 'rules' };
    case 'bye': return { text: BYE, source: 'rules' };
    case 'tip': return { text: `Today's tip: ${TIPS[new Date().getDate() % TIPS.length]}`, source: 'rules' };
    case 'live': return { text: await liveReply(message), source: 'live' };
    case 'forecast': return { text: await forecastReply(message), source: 'live' };
  }
  const banded = bandNoteFor(message);
  if (banded) return { text: banded.answer, source: 'rules' };
  const [top] = await retrieve(message);
  if (top.score < top.threshold) return { text: NOT_SURE, source: 'rules' };
  return { text: top.note.answer, source: top.threshold === NOTE_THRESHOLD ? 'encoder' : 'tfidf' };
}

export async function reply(message: string): Promise<string> {
  return (await answer(message)).text;
}
