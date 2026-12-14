import React from 'react';
import { PageHeader } from '../components/ui';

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

/** What GeoTrace is, where every number comes from, and its limits. */
const AboutPage: React.FC = () => (
  <>
    <PageHeader title="About GeoTrace" sub="Live air quality for any place on Earth, explained plainly. No key, no paid service, no app server: it runs in your browser." />
    <div className="max-w-3xl space-y-10 text-[17px] leading-relaxed">
      <section aria-labelledby="how-h" className="space-y-3">
        <h2 id="how-h" className="h-section">How it works</h2>
        <p>Every air number comes from the Copernicus Atmosphere Monitoring Service model, fetched live through Open-Meteo. Categories, colours and advice follow the US EPA AQI; "above guideline" means above the WHO 2021 level. Nothing is made up: when a service does not answer, the screen says so.</p>
        <p>The photo haze check and the chat run on your device. The haze check is a small image model (DINOv2-small with a trained head) that gives an estimate from how the photo looks, never a measurement. The chat answers emergencies and medicine questions with safety replies, live questions with the real data for the place you name, and everything else from 40 written notes.</p>
      </section>
      <section aria-labelledby="lim-h" className="space-y-3">
        <h2 id="lim-h" className="h-section">Limits</h2>
        <ul className="list-disc pl-5 space-y-2 marker:text-muted">
          <li>The model works on a grid about 10 to 40 km wide. A busy road, a fire or a valley can be worse than shown, and values can differ from your local government station.</li>
          <li>Health text is general guidance from the US EPA, not medical advice. If you have symptoms, talk to a doctor; for trouble breathing or chest pain, call your local emergency number.</li>
          <li>The free map servers that list nearby places are often busy. GeoTrace caches answers for a week, tries three servers twice, then asks Nominatim, and tells you plainly if all of them fail.</li>
          <li>Accounts, settings and saved places live in this browser only. There is no password reset and no sync between devices yet.</li>
        </ul>
      </section>
      <section aria-labelledby="priv-h" className="space-y-3">
        <h2 id="priv-h" className="h-section">Privacy</h2>
        <p>Your account, settings, saved places, recent places and photo feedback stay in this browser. The live services receive only the coordinates or the name of the place you look at. Your location is used only when you press "Use my location", and the browser asks you first.</p>
      </section>
      <section aria-labelledby="src-h">
        <h2 id="src-h" className="h-section mb-3">Data sources and licences</h2>
        <div className="overflow-x-auto"><table className="data-table w-full text-[15px] min-w-[36rem]">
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
