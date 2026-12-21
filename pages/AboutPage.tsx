import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../components/ui';
import metrics from '../ml/reports/metrics.json';
import chat from '../ml/reports/chat.json';
import { helpFor, NOT_KNOWN, REPORT_URL } from '../services/help';

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const PHOTO = (['commons', 'sapid'] as const).map(s => ({ s, ...metrics.test[s] }));

const SOURCES: [string, string, string, string][] = [
  ['Open-Meteo Air Quality API', 'https://open-meteo.com/en/docs/air-quality-api', 'Current AQI, pollutants, 2-day forecast, 30-day history (Copernicus CAMS model data)', 'CC BY 4.0. The free API is for non-commercial use (up to 10,000 calls a day); a commercial launch needs an Open-Meteo plan or a self-hosted copy.'],
  ['Open-Meteo Geocoding API', 'https://open-meteo.com/en/docs/geocoding-api', 'Place search and suggestions while you type', 'CC BY 4.0 (GeoNames)'],
  ['OpenStreetMap Nominatim', 'https://operations.osmfoundation.org/policies/nominatim/', 'Place names, address search, and hospitals and parks when Overpass is down', 'ODbL. At most one request per second, results cached, no search-as-you-type.'],
  ['OpenStreetMap Overpass', 'https://overpass-api.de/', 'Nearby hospitals, clinics and parks (three public servers tried in turn)', 'ODbL, © OpenStreetMap contributors'],
  ['Esri World Imagery', 'https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9', 'Close-up globe tiles and report pictures', 'Esri terms; Esri, Maxar, Earthstar Geographics'],
  ['NASA Blue Marble and Black Marble', 'https://github.com/vasturiano/three-globe', 'Day and night globe imagery (from the three-globe examples)', 'NASA imagery; three-globe MIT'],
  ['US EPA AQI guidance (EPA-454/B-24-002)', 'https://www.airnow.gov/aqi/aqi-basics/', 'AQI categories, colours and health guidance', 'US government work'],
  ['WHO air quality guidelines (2021)', 'https://www.who.int/publications/i/item/9789240034228', 'Guideline levels for each pollutant', 'Cited'],
];

/** Questions about using the app, answered on the device from written help (services/help.ts). */
const AppHelp: React.FC = () => {
  const [q, setQ] = useState('');
  const [reply, setReply] = useState<string | null>(null);
  return (
    <section aria-labelledby="help-h" className="space-y-3">
      <h2 id="help-h" className="h-section">Questions about the app</h2>
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (q.trim()) setReply(helpFor(q)?.answer ?? NOT_KNOWN); }}>
        <label htmlFor="help-q" className="sr-only">Your question about GeoTrace</label>
        <input id="help-q" value={q} maxLength={200} onChange={e => setQ(e.target.value)} placeholder="For example: does it work offline?" className="field flex-1" autoComplete="off" />
        <button type="submit" disabled={!q.trim()} className="btn btn-primary">Ask</button>
      </form>
      {reply && <p role="status" className="rounded-card border border-line bg-sunken px-4 py-3 text-[15px]">{reply}</p>}
      <p className="hint">Answers come from this app's own help text, on your device (works offline). <a className="link" href={REPORT_URL} target="_blank" rel="noreferrer">Report a problem</a></p>
    </section>
  );
};

/** What GeoTrace is, where every number comes from, and its limits. */
const AboutPage: React.FC = () => (
  <>
    <PageHeader title="About and sources" sub="Live air quality for any place on Earth, explained plainly. No key, no paid service, no app server: it runs in your browser." />
    <div className="max-w-3xl space-y-10 text-[17px] leading-relaxed">
      <section aria-labelledby="how-h" className="space-y-3">
        <h2 id="how-h" className="h-section">How it works</h2>
        <p>Every air number comes from the Copernicus Atmosphere Monitoring Service model, fetched live through Open-Meteo. Categories, colours and advice follow the US EPA AQI; "above guideline" means above the WHO 2021 level. Nothing is made up: when a service does not answer, the screen says so.</p>
        <p>The photo haze check and the chat run on your device. No language model or chatbot is used anywhere, and no answer is generated text: every reply is written by people or built by rules from live data.</p>
      </section>
      <AppHelp />
      <section aria-labelledby="ai-h" className="space-y-3">
        <h2 id="ai-h" className="h-section">Where each answer comes from</h2>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-labelledby="ai-h"><table className="data-table w-full text-[15px] min-w-[36rem]">
          <thead><tr><th>Screen</th><th>Source label you see</th><th>What it is</th></tr></thead>
          <tbody>
            <tr><td className="font-semibold">Photo check</td><td>Trained model</td><td>A logistic-regression head we trained (<code>ml/train.py</code>) on features from DINOv2-small, a pretrained image encoder. Trained and tested on real photos: SAPID (Mendeley Data, CC BY 4.0) and hand-checked Wikimedia Commons photos.</td></tr>
            <tr><td className="font-semibold">Ask</td><td>Written rules</td><td>Emergencies, medicine questions, greetings, tips and questions about one AQI value.</td></tr>
            <tr><td /><td>Live data with written rules</td><td>The air now or the forecast for a place, from Open-Meteo, put into fixed sentences.</td></tr>
            <tr><td /><td>Pretrained encoder (MiniLM)</td><td>A pretrained sentence encoder picks the closest of 40 written notes (word matching if it cannot load). Nothing was trained.</td></tr>
            <tr><td className="font-semibold">Dashboard, reports</td><td>Copernicus CAMS via Open-Meteo</td><td>Model data with the US EPA AQI and WHO guideline rules.</td></tr>
          </tbody>
        </table></div>
      </section>
      <section aria-labelledby="test-h" className="space-y-3">
        <h2 id="test-h" className="h-section">How well the photo check does</h2>
        <p>Test photos it never saw in training (<code>ml/reports/metrics.json</code>, {metrics.date}). Majority is always answering "{metrics.majority_label}"; colour statistics is a simple model on 12 colour and brightness numbers.</p>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-labelledby="test-h"><table className="data-table w-full text-[15px] min-w-[36rem]">
          <thead><tr><th>Test photos</th><th>Majority</th><th>Colour statistics</th><th>Shipped model</th></tr></thead>
          <tbody>{PHOTO.map(t => (
            <tr key={t.s}>
              <td>{t.s === 'commons' ? 'Commons, visible haze vs blue sky' : 'SAPID, Good vs Moderate or worse air'} (<span className="font-mono">{t.counts.clear + t.counts.hazy}</span>)</td>
              {[t.majority, t.colour_stats, t.shipped_head].map((m, i) => <td key={i} className="font-mono">{pct(m.accuracy)} · F1 {m.macro_f1.toFixed(2)}</td>)}
            </tr>
          ))}</tbody>
        </table></div>
        <p>Accuracy and macro-F1. On SAPID most test photos are hazy, so always answering "hazy" gets a higher accuracy than the model; the model's macro-F1 is higher, but it cannot reliably tell Good from Moderate air. That is why the result is always an estimate and points to the live AQI.</p>
        <p>Ask: the right note first for <span className="font-mono">{pct(chat.test.top1)}</span> of {chat.questions.test} reworded test questions, written by the team (not generated).</p>
      </section>
      <section aria-labelledby="lim-h" className="space-y-3">
        <h2 id="lim-h" className="h-section">Limits</h2>
        <ul className="list-disc pl-5 space-y-2 marker:text-muted">
          <li>The model works on a grid about 10 to 40 km wide. A busy road, a fire or a valley can be worse than shown, and values can differ from your local government station.</li>
          <li>Health text is general guidance from the US EPA, not medical advice. If you have symptoms, talk to a doctor; for trouble breathing or chest pain, call your local emergency number.</li>
          <li>The free map servers that list nearby places are often busy. GeoTrace caches answers for a week, tries three servers twice, then asks Nominatim, and tells you plainly if all of them fail.</li>
          <li>There are no accounts. Settings and saved places live in this browser only, with no sync between devices; <Link className="link" to="/your-data">Your data</Link> shows and deletes them.</li>
        </ul>
      </section>
      <section aria-labelledby="priv-h" className="space-y-3">
        <h2 id="priv-h" className="h-section">Privacy</h2>
        <p>Your settings, saved places, recent places and photo feedback stay in this browser. The live services receive only the coordinates or the name of the place you look at. Your location is used only when you press "Use my location", and the browser asks you first.</p>
      </section>
      <section aria-labelledby="src-h">
        <h2 id="src-h" className="h-section mb-3">Data sources and licences</h2>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-labelledby="src-h"><table className="data-table w-full text-[15px] min-w-[36rem]">
          <thead><tr><th>Source</th><th>Used for</th><th>Licence and terms</th></tr></thead>
          <tbody>{SOURCES.map(([name, url, use, lic]) => <tr key={name}><td><a className="link font-semibold" href={url} target="_blank" rel="noreferrer">{name}</a></td><td>{use}</td><td className="text-muted">{lic}</td></tr>)}</tbody>
        </table></div>
        <p className="hint mt-3">Home page video: Temelin.ogv by Rkocman, Wikimedia Commons, CC BY-SA 4.0. Models: DINOv2-small (Meta) and all-MiniLM-L6-v2, both Apache-2.0.</p>
      </section>
      <section aria-labelledby="team-h" className="space-y-2">
        <h2 id="team-h" className="h-section">Team Zencoders</h2>
        <p>Namburi Rishika (team lead), Nooka Nikshith, Pacha Likhitha Sai and Ambadasu Amshuman. Questions and problems: <a className="link" href="https://github.com/nikshith-nooka/GeoTrace-AI/issues" target="_blank" rel="noreferrer">GitHub issues</a>.</p>
      </section>
    </div>
  </>
);

export default AboutPage;
