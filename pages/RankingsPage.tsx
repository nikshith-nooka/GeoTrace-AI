import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { currentAqiManyWithTime } from '../services/airData';
import { rankCities, type RankRow, type Scope } from '../services/discover';
import { formatDistance, formatHour, useProfile } from '../services/profile';
import { timeAgo } from '../services/http';
import { dotCities, REGIONS, type Region } from '../data/cities';
import { AqiBadge, ErrorState, ErrorText, PageHeader, Skeleton, Spinner, StaleNote } from '../components/ui';
import { LocateIcon } from '../components/icons';

type Live = Awaited<ReturnType<typeof currentAqiManyWithTime>>;
const NEAR_COUNT = 10;
const mapLink = (r: RankRow) => `/map?lat=${r.city.lat.toFixed(4)}&lng=${r.city.lng.toFixed(4)}&name=${encodeURIComponent(`${r.city.name}, ${r.city.country}`)}`;

/** Cleanest and most polluted of the 50 tracked cities right now, by region or near you. */
const RankingsPage: React.FC = () => {
  const profile = useProfile();
  const [live, setLive] = useState<Live | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [region, setRegion] = useState<Region | 'All'>('All');
  const [near, setNear] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState('');

  useEffect(() => {
    setError(false); setLive(null);
    currentAqiManyWithTime(dotCities).then(setLive).catch(() => setError(true));
  }, [attempt]);

  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) return setLocError('This browser cannot share your location. Pick a region instead.');
    setLocating(true); setLocError('');
    navigator.geolocation.getCurrentPosition(pos => { setLocating(false); setNear({ lat: pos.coords.latitude, lng: pos.coords.longitude }); },
      err => { setLocating(false); setLocError(err.code === err.PERMISSION_DENIED ? 'Location access was not allowed. Pick a region instead.' : 'Your location could not be found. Pick a region instead.'); },
      { timeout: 10000, maximumAge: 600000 });
  }, []);

  const scope: Scope = near ? { near, count: NEAR_COUNT } : { region };
  const ranked = useMemo(() => (live ? rankCities(dotCities, live, scope) : null), [live, near, region]); // eslint-disable-line react-hooks/exhaustive-deps
  const where = near ? `the ${NEAR_COUNT} tracked cities nearest you` : region === 'All' ? 'the whole world' : region;
  const half = ranked ? Math.min(10, Math.ceil(ranked.rows.length / 2)) : 0;
  const cleanest = ranked ? ranked.rows.slice(0, half) : [];
  const worst = ranked ? [...ranked.rows].reverse().slice(0, half) : [];

  const Table: React.FC<{ rows: RankRow[]; caption: string }> = ({ rows, caption }) => (
    <table className="data-table w-full text-[15px] tabular">
      <caption className="sr-only">{caption}</caption>
      <thead><tr><th className="pl-4 w-10">#</th><th>City</th><th>AQI</th><th className="pr-4">Reading</th></tr></thead>
      <tbody>{rows.map((r, i) => (
        <tr key={r.city.name}>
          <td className="pl-4 text-muted">{i + 1}</td>
          <td><Link to={mapLink(r)} className="font-semibold hover:underline">{r.city.name}</Link><span className="block text-sm text-muted">{r.city.country}{r.km != null ? ` · ${formatDistance(r.km, profile.distance)} away` : ''}</span></td>
          <td><span className="font-display text-xl font-semibold">{r.aqi}</span><div><AqiBadge aqi={r.aqi} short className="text-sm text-muted" /></div></td>
          <td className="pr-4 text-sm text-muted">{r.time ? `${formatHour(r.time.slice(11, 16), profile.clock)} local` : 'Time not given'}<span className="block">CAMS via Open-Meteo</span></td>
        </tr>
      ))}</tbody>
    </table>
  );

  return (
    <>
      <PageHeader title="Rankings" sub="The cleanest and most polluted air right now among the 50 cities on the map, from live model data." />
      <div className="flex flex-wrap items-end gap-3 mb-6">
        <div className="w-56"><label htmlFor="r-region" className="label">Region</label>
          <select id="r-region" value={near ? 'near' : region} onChange={e => { if (e.target.value === 'near') return; setNear(null); setRegion(e.target.value as Region | 'All'); }} className="field h-10">
            <option value="All">Whole world</option>{REGIONS.map(r => <option key={r}>{r}</option>)}{near && <option value="near">Near me</option>}
          </select>
        </div>
        <button onClick={near ? () => setNear(null) : locate} className="btn btn-secondary h-10" aria-pressed={!!near}>
          {locating ? <Spinner /> : <LocateIcon className="w-4 h-4" />}{near ? 'Stop using my location' : 'Near me'}
        </button>
        <p className="hint basis-full">Near me asks for your location only when you press it, and it stays on this device.</p>
        {locError && <ErrorText className="text-sm basis-full">{locError}</ErrorText>}
      </div>

      {error && <ErrorState message="The live city values could not be loaded. Check your connection and try again." onRetry={() => setAttempt(a => a + 1)} />}
      {!live && !error && <div className="grid lg:grid-cols-2 gap-6"><Skeleton className="h-96" /><Skeleton className="h-96" /></div>}
      {live && ranked && (
        <>
          <StaleNote at={live.fetchedAt} stale={live.stale} onRetry={() => setAttempt(a => a + 1)} className="mb-4" />
          <p className="text-[15px] mb-4" role="status">
            {ranked.rows.length} cities ranked{near ? <>, from {where}</> : <> in {where}</>}.{ranked.noData > 0 && <> <strong>{ranked.noData} {ranked.noData === 1 ? 'city had' : 'cities had'} no data</strong> (no value, or every pollutant read 0) and {ranked.noData === 1 ? 'is' : 'are'} left out.</>}
            {' '}Fetched {timeAgo(live.fetchedAt)}.
          </p>
          {ranked.rows.length === 0 ? <p className="text-muted">No city in {where} has usable data right now.</p> : (
            <div className="grid lg:grid-cols-2 gap-6 items-start">
              <section aria-labelledby="clean-h" className="panel overflow-hidden"><h2 id="clean-h" className="h-section px-4 pt-4 pb-2">Cleanest now</h2><Table rows={cleanest} caption={`Cleanest cities now, ${where}`} /></section>
              <section aria-labelledby="worst-h" className="panel overflow-hidden"><h2 id="worst-h" className="h-section px-4 pt-4 pb-2">Most polluted now</h2><Table rows={worst} caption={`Most polluted cities now, ${where}`} /></section>
            </div>
          )}
          <p className="hint mt-4">US AQI from the Copernicus Atmosphere Monitoring Service model (about 10 to 40 km grid) via Open-Meteo. Reading times are local to each city. A model estimate, not a street sensor.</p>
        </>
      )}
    </>
  );
};

export default RankingsPage;
