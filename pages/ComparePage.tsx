import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchAir, fetchAirMany, NetworkError, type AirData, type Freshness } from '../services/airData';
import { modelGap } from '../services/aqi';
import { forecastSeries } from '../services/airReport';
import { currentPollutants, dailySeries, timesGuideline } from '../services/explore';
import { compareQuery, MAX_COMPARE, parseCompare } from '../services/discover';
import { listPlaces, displayName, type SavedPlace } from '../services/accounts';
import { formatHour, useProfile } from '../services/profile';
import type { Place } from '../types';
import { PlaceSearch } from '../components/PlaceSearch';
import { DailyTrend } from '../components/charts';
import { AqiBadge, EmptyState, ErrorState, HourBars, PageHeader, PollutantLink, Skeleton, StaleNote } from '../components/ui';
import { useToast } from '../components/Toast';
import { AlertIcon, CheckIcon, CloseIcon, LayersIcon, PlusIcon } from '../components/icons';

type Now = { air: AirData & Freshness } | { error: string } | null;
type History = { days: { date: string; aqi: number }[][]; at: number; stale: boolean } | { error: string } | null;
const short = (p: Place) => p.name.split(',')[0];
const errText = (e: unknown, what: string) => (e instanceof NetworkError ? e.message : `The ${what} could not be loaded.`);

/** Two to four places side by side: now, the next 24 hours, 30 days and the pollutants. The URL is the share link. */
const ComparePage: React.FC = () => {
  const profile = useProfile();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const places = parseCompare(params);
  const key = compareQuery(places);
  const [now, setNow] = useState<Now[]>([]);
  const [history, setHistory] = useState<History>(null);
  const [mine, setMine] = useState<SavedPlace[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => { listPlaces('saved').then(setMine).catch(() => setMine([])); }, []);

  const load = useCallback(() => {
    setNow(places.map(() => null)); setHistory(null);
    places.forEach((p, i) => fetchAir(p.lat, p.lng).then(air => setNow(n => Object.assign([...n], { [i]: { air } })), e => setNow(n => Object.assign([...n], { [i]: { error: errText(e, 'air now') } }))));
    if (places.length) fetchAirMany(places, 30).then(r => setHistory({ days: r.places.map(dailySeries), at: r.fetchedAt, stale: r.stale }), e => setHistory({ error: errText(e, '30-day history') }));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(load, [load]);

  const setPlaces = (ps: Place[]) => setParams(new URLSearchParams(compareQuery(ps)), { replace: true });
  const add = (p: Place) => {
    if (places.some(x => Math.abs(x.lat - p.lat) < 0.005 && Math.abs(x.lng - p.lng) < 0.005)) return toast(`${short(p)} is already in the comparison.`);
    setPlaces([...places, p]);
  };
  const remove = (i: number) => setPlaces(places.filter((_, j) => j !== i));
  const link = `${location.origin}${import.meta.env.BASE_URL}compare?${key}`;
  const share = async () => {
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Air quality comparison', url: link });
      else { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); }
    } catch { /* cancelled */ }
  };
  const suggestions = [...(profile.homeCity ? [profile.homeCity] : []), ...mine].filter(p => !places.some(x => Math.abs(x.lat - p.lat) < 0.005 && Math.abs(x.lng - p.lng) < 0.005)).slice(0, 6);

  const ready = now.map(n => (n && 'air' in n ? n.air : null));
  const freshness = ready.find(a => a?.stale);

  return (
    <>
      <PageHeader title="Compare places" sub={`Up to ${MAX_COMPARE} places side by side: the air now, the next 24 hours, the last 30 days and each pollutant.`}
        actions={places.length >= 2 ? <button onClick={share} className="btn btn-secondary btn-sm">{copied ? <><CheckIcon className="w-4 h-4" />Link copied</> : <><LayersIcon className="w-4 h-4" />Share this comparison</>}</button> : undefined} />

      <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Places in the comparison">
        {places.map((p, i) => (
          <span key={p.name + p.lat} className="inline-flex items-center rounded-md border border-line bg-surface h-9 pl-3 text-sm font-semibold max-w-[18rem]">
            <span className="truncate">{p.name}</span>
            <button onClick={() => remove(i)} className="px-2 h-full text-muted hover:text-danger" aria-label={`Remove ${p.name} from the comparison`}><CloseIcon className="w-3.5 h-3.5" /></button>
          </span>
        ))}
      </div>
      {places.length < MAX_COMPARE && (
        <div className="max-w-2xl space-y-3">
          <PlaceSearch onPick={add} locate={false} placeholder={places.length ? 'Add another place' : 'Add a place to compare'} />
          {suggestions.length > 0 && <div className="flex flex-wrap gap-2 items-center"><span className="text-sm text-muted">Your places:</span>{suggestions.map(p => (
            <button key={p.lat + ',' + p.lng} onClick={() => add({ name: p.name, lat: p.lat, lng: p.lng })} className="btn btn-ghost btn-sm"><PlusIcon className="w-4 h-4" />{'label' in p ? displayName(p as SavedPlace) : short(p)}</button>
          ))}</div>}
        </div>
      )}
      <p className="hint mt-2">The share link holds only the place names and coordinates, nothing about you.</p>

      {places.length < 2 && <div className="mt-8"><EmptyState icon={<LayersIcon className="w-6 h-6" />} title={places.length ? 'Add one more place' : 'Choose two to four places'} body="Search above or pick one of your places." /></div>}

      {places.length >= 2 && (
        <div className="mt-8 space-y-6">
          {freshness && <StaleNote at={freshness.fetchedAt} stale onRetry={load} />}
          <section aria-labelledby="c-now" className="panel overflow-x-auto" tabIndex={0}>
            <h2 id="c-now" className="h-section px-4 pt-4 pb-2">Now</h2>
            <table className="data-table w-full text-[15px] tabular">
              <thead><tr><th className="pl-4">Place</th><th>US AQI</th><th className="pr-4">Reading</th></tr></thead>
              <tbody>{places.map((p, i) => {
                const n = now[i], air = ready[i], gap = air ? modelGap(air.current) : false;
                return (
                  <tr key={p.name + p.lat}>
                    <td className="pl-4 font-semibold"><Link to={`/map?lat=${p.lat.toFixed(4)}&lng=${p.lng.toFixed(4)}&name=${encodeURIComponent(p.name)}`} className="hover:underline">{p.name}</Link></td>
                    <td>{!n ? <Skeleton className="h-6 w-24" /> : 'error' in n ? <span className="inline-flex items-start gap-1.5 text-sm text-danger"><AlertIcon className="w-4 h-4 mt-0.5 shrink-0" />{n.error}</span> : gap ? <span className="text-sm text-muted">Data probably missing</span>
                      : <span className="inline-flex items-center gap-2"><strong className="font-display text-xl">{Math.round(air!.current.us_aqi!)}</strong><AqiBadge aqi={air!.current.us_aqi!} short className="text-sm text-muted" /></span>}</td>
                    <td className="pr-4 text-sm text-muted">{air ? `${formatHour(air.current.time.slice(11, 16), profile.clock)} local, CAMS via Open-Meteo` : ''}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </section>

          <section aria-labelledby="c-24" className="panel p-5">
            <h2 id="c-24" className="h-section mb-3">Next 24 hours</h2>
            <div className="grid sm:grid-cols-2 gap-6">{places.map((p, i) => {
              const air = ready[i];
              return <div key={p.name + p.lat}><h3 className="font-semibold mb-2">{short(p)}</h3>
                {!air ? (now[i] && 'error' in now[i]! ? <p className="text-sm text-muted">Not available.</p> : <Skeleton className="h-32" />)
                  : modelGap(air.current) ? <p className="text-sm text-muted">Data probably missing, so no forecast is shown.</p>
                  : <HourBars hours={forecastSeries(air, 23, 1)} clock={profile.clock} label={`Hourly AQI forecast for ${p.name}`} />}</div>;
            })}</div>
          </section>

          <section aria-labelledby="c-30" className="panel p-5">
            <h2 id="c-30" className="h-section mb-3">Daily average AQI, last 30 days</h2>
            {!history ? <Skeleton className="h-64" /> : 'error' in history ? <ErrorState message={history.error} onRetry={load} /> : (
              <>
                <DailyTrend series={places.map((p, i) => ({ name: short(p), days: history.days[i] ?? [] })).filter(s => s.days.length)} />
                {places.some((_, i) => !history.days[i]?.length) && <p className="hint mt-2">No complete days came back for {places.filter((_, i) => !history.days[i]?.length).map(short).join(', ')}.</p>}
                <p className="hint mt-1">{history.days.map((d, i) => `${short(places[i])}: ${d.length} days`).join(' · ')}. Days with fewer than 12 hourly values are left out.</p>
              </>
            )}
          </section>

          <section aria-labelledby="c-poll" className="panel overflow-x-auto" tabIndex={0}>
            <h2 id="c-poll" className="h-section px-4 pt-4 pb-2">Pollutants now</h2>
            <table className="data-table w-full text-[15px] tabular">
              <thead><tr><th className="pl-4">Pollutant</th>{places.map(p => <th key={p.name + p.lat}>{short(p)}</th>)}<th className="pr-4">WHO guideline</th></tr></thead>
              <tbody>{(['PM2.5', 'PM10', 'O₃', 'NO₂', 'SO₂', 'CO']).map(name => {
                const cells = ready.map(a => (a && !modelGap(a.current) ? currentPollutants(a).find(x => x.name === name) : undefined));
                const any = cells.find(Boolean);
                return (
                  <tr key={name}>
                    <td className="pl-4 font-semibold"><PollutantLink name={name} /></td>
                    {cells.map((c, i) => <td key={i} className={c && c.value > c.guideline ? 'text-danger font-semibold' : ''}>{c ? <>{c.value} <span className="text-xs text-muted">{c.unit}</span>{c.value > c.guideline && <span className="block text-xs">{timesGuideline(c.value / c.guideline)}</span>}</> : <span className="text-muted">–</span>}</td>)}
                    <td className="pr-4 text-sm text-muted">{any ? `${any.guideline} ${any.unit}` : ''}</td>
                  </tr>
                );
              })}</tbody>
            </table>
            <p className="hint px-4 py-3">WHO 2021: 24-hour levels, 8-hour for ozone. Red means above the guideline. A dash means no value, or data that looks missing.</p>
          </section>
          <p className="text-sm text-muted">Copernicus CAMS model data (about 10 to 40 km grid) via Open-Meteo. A model estimate, not a sensor next to you.</p>
        </div>
      )}
    </>
  );
};

export default ComparePage;
