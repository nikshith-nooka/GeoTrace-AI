import React from 'react';
import { Link } from 'react-router-dom';
import type { CityHealthSnapshot } from '../types';
import { localiseTimes, useProfile } from '../services/profile';
import { majorCities } from '../data/cities';
import { ChartIcon } from './icons';

/** The 30-day snapshot for one of the ten labelled cities. */
export const CityHealthReport: React.FC<{ snapshot: CityHealthSnapshot; titleId?: string }> = ({ snapshot, titleId }) => {
  const { clock } = useProfile();
  const city = majorCities.find(c => c.name === snapshot.cityName);
  return (
    <article className="p-5 space-y-7">
      <header className="space-y-1 pr-12">
        <h2 id={titleId} tabIndex={-1} className="font-display text-2xl font-semibold leading-tight outline-none">{snapshot.cityName}</h2>
        <p className="text-muted">The last 30 days of air</p>
      </header>
      <div className="flex items-end gap-4">
        <p className="font-display text-[4.5rem] leading-[0.85] font-semibold tabular">{snapshot.overallScore}</p>
        <p className="pb-1 text-[15px] text-muted max-w-[16rem]">Clean-air score out of 100: 100 minus half the 30-day average US AQI.</p>
      </div>
      <section aria-labelledby="c-hi"><h3 id="c-hi" className="h-section mb-2">Highlights</h3>
        <ul className="space-y-2 list-disc pl-5 marker:text-muted">{snapshot.highlights.map(h => <li key={h}>{localiseTimes(h, clock)}</li>)}</ul>
      </section>
      <section aria-labelledby="c-watch"><h3 id="c-watch" className="h-section mb-2">Things to watch</h3>
        <ul className="space-y-2 list-disc pl-5 marker:text-muted">{snapshot.riskFactors.map(r => <li key={r}>{localiseTimes(r, clock)}</li>)}</ul>
      </section>
      {city && <Link to={`/data?lat=${city.lat}&lng=${city.lng}&name=${encodeURIComponent(city.name)}`} className="btn btn-secondary btn-sm"><ChartIcon className="w-4 h-4" />Charts for the 30 days</Link>}
      <p className="text-sm text-muted">Data from the Copernicus Atmosphere Monitoring Service model via Open-Meteo.</p>
    </article>
  );
};
