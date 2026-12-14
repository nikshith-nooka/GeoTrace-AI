import React, { useCallback, useEffect, useState } from 'react';
import { fetchAirMany, NetworkError, type AirLite } from '../services/airData';
import { dailySeries } from '../services/explore';
import { displayName, type SavedPlace } from '../services/accounts';
import { DailyTrend } from './charts';
import { AqiBadge, ErrorState, Skeleton, StaleNote } from './ui';

const MAX_LINES = 6;
const gap = (c: AirLite['current']) => [c.pm2_5, c.pm10, c.nitrogen_dioxide, c.ozone].every(v => v === 0);
const fmt = (d: string) => new Date(`${d}T12:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** Your saved places side by side: the AQI now and over the last 30 days, from one Open-Meteo request. */
const SavedComparison: React.FC<{ places: SavedPlace[] }> = ({ places }) => {
  const [state, setState] = useState<{ airs: AirLite[]; at: number; stale: boolean } | { error: string } | null>(null);
  const load = useCallback(() => {
    setState(null);
    fetchAirMany(places, 30).then(r => setState({ airs: r.places, at: r.fetchedAt, stale: r.stale }))
      .catch(e => setState({ error: e instanceof NetworkError ? e.message : 'The history for your places could not be loaded.' }));
  }, [places]);
  useEffect(load, [load]);

  if (!state) return <div className="space-y-3" aria-label="Loading the comparison"><Skeleton className="h-40" /><Skeleton className="h-64" /></div>;
  if ('error' in state) return <ErrorState message={state.error} onRetry={load} />;

  const rows = places.map((p, i) => {
    const air = state.airs[i];
    const days = air ? dailySeries(air) : [];
    const missing = !air || gap(air.current);
    const worst = days.reduce<{ date: string; aqi: number } | null>((w, d) => (!w || d.aqi > w.aqi ? d : w), null);
    return {
      p, days, missing, worst,
      now: !missing && air.current.us_aqi != null ? Math.round(air.current.us_aqi) : null,
      avg: days.length ? Math.round(days.reduce((a, d) => a + d.aqi, 0) / days.length) : null,
      good: days.filter(d => d.aqi <= 50).length,
    };
  });

  return (
    <div className="space-y-5">
      <StaleNote at={state.at} stale={state.stale} onRetry={load} />
      <div className="panel overflow-x-auto">
        <table className="data-table w-full text-[15px] tabular">
          <caption className="sr-only">Your saved places now and over the last 30 days</caption>
          <thead><tr><th className="pl-4">Place</th><th>Now</th><th>30-day average</th><th>Good days</th><th className="pr-4">Worst day</th></tr></thead>
          <tbody>{rows.map(r => (
            <tr key={r.p.id}>
              <td className="pl-4 font-semibold">{displayName(r.p)}</td>
              <td>{r.now != null ? <span className="inline-flex items-center gap-2"><strong className="font-display text-lg">{r.now}</strong><AqiBadge aqi={r.now} short className="text-sm text-muted" /></span> : <span className="text-muted text-sm">{r.missing ? 'Data probably missing' : 'No value'}</span>}</td>
              <td>{r.avg != null ? <span className="inline-flex items-center gap-2">{r.avg}<AqiBadge aqi={r.avg} short className="text-sm text-muted" /></span> : <span className="text-muted text-sm">Not enough data</span>}</td>
              <td>{r.days.length ? `${r.good} of ${r.days.length}` : '–'}</td>
              <td className="pr-4">{r.worst ? `${r.worst.aqi} on ${fmt(r.worst.date)}` : '–'}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <div className="panel p-5">
        <h3 className="font-semibold mb-2">Daily average AQI, last 30 days</h3>
        <DailyTrend series={rows.filter(r => r.days.length).slice(0, MAX_LINES).map(r => ({ name: displayName(r.p).split(',')[0], days: r.days }))} />
        {rows.filter(r => r.days.length).length > MAX_LINES && <p className="hint mt-2">The chart shows your first {MAX_LINES} places; the table lists all of them.</p>}
      </div>
      <p className="hint">Copernicus CAMS model data via Open-Meteo. Days with fewer than 12 hourly values are left out. A "good day" averaged AQI 50 or below.</p>
    </div>
  );
};

export default SavedComparison;
