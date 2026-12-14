import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchAirMany, NetworkError, type AirLite } from '../services/airData';
import { briefingFor } from '../services/briefing';
import { alertForPlace, placesToWatch, type Watched } from '../services/notify';
import { ACTIVITIES, formatHour, saveProfile, useProfile, type Activity } from '../services/profile';
import { useSession } from '../services/accounts';
import { category } from '../services/aqi';
import { AqiBadge, EmptyState, ErrorState, Skeleton, StaleNote } from './ui';
import { AlertIcon, BellIcon, BookmarkIcon, GlobeIcon, PinIcon } from './icons';

const mapLink = (p: { lat: number; lng: number; name: string }) => `/map?lat=${p.lat.toFixed(4)}&lng=${p.lng.toFixed(4)}&name=${encodeURIComponent(p.name)}`;
const gap = (c: AirLite['current']) => [c.pm2_5, c.pm10, c.nitrogen_dioxide, c.ozone].every(v => v === 0);

type State = { places: Watched[]; airs: AirLite[]; at: number; stale: boolean } | { error: string } | null;

/** The personal daily briefing for the home place and every saved place, with in-app forecast alerts. */
export const Briefing: React.FC = () => {
  const profile = useProfile();
  const session = useSession();
  const [state, setState] = useState<State>(null);

  const load = useCallback(async () => {
    setState(null);
    try {
      const places = await placesToWatch(profile);
      const r = await fetchAirMany(places);
      setState({ places, airs: r.places, at: r.fetchedAt, stale: r.stale });
    } catch (e) {
      setState({ error: e instanceof NetworkError ? e.message : 'The forecasts for your places could not be loaded.' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, profile.homeCity, profile.alertAt]);
  useEffect(() => { load(); }, [load]);

  const t = (s: string) => formatHour(s, profile.clock);
  const ready = state && 'places' in state ? state : null;
  const alerts = ready ? ready.places.flatMap((p, i) => { const a = ready.airs[i] && !gap(ready.airs[i].current) ? alertForPlace(ready.airs[i], p.alertAt) : null; return a ? [{ p, a }] : []; }) : [];

  return (
    <section aria-labelledby="brief-h" className="mt-10 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="brief-h" className="h-section">Your briefing</h2>
          <p className="text-muted text-[15px]">Today's cleanest and worst hours for your places, from the live forecast.</p>
        </div>
        <label className="flex items-center gap-2 text-[15px]">
          <span className="text-muted">Outdoors I usually</span>
          <select value={profile.activity ?? ''} onChange={e => saveProfile({ activity: (e.target.value || null) as Activity | null })} className="field h-10 w-auto pr-8">
            <option value="">Choose an activity</option>
            {ACTIVITIES.map(a => <option key={a.id} value={a.id}>{a.label.toLowerCase()}</option>)}
          </select>
        </label>
      </div>

      {state === null && <div className="grid sm:grid-cols-2 gap-3" aria-label="Loading your briefing"><Skeleton className="h-40" /><Skeleton className="h-40" /></div>}
      {state && 'error' in state && <ErrorState message={state.error} onRetry={load} />}
      {ready && ready.places.length === 0 && (
        <EmptyState icon={<BookmarkIcon className="w-6 h-6" />} title="No places to brief you on yet" body="Set a home place or save places from the map or Search. Each one then gets its best hours here."
          action={<Link to="/map" className="btn btn-secondary btn-sm"><GlobeIcon className="w-4 h-4" />Open the map</Link>} />
      )}

      {ready && <StaleNote at={ready.at} stale={ready.stale} onRetry={load} />}

      {alerts.length > 0 && (
        <div role="status" className="rounded-card border border-danger/40 bg-danger/5 p-4 space-y-2">
          <p className="font-semibold flex items-center gap-2"><AlertIcon className="w-5 h-5 text-danger" />Alerts</p>
          <ul className="space-y-1.5 text-[15px]">{alerts.map(({ p, a }) => (
            <li key={p.key}><strong>{p.name}</strong>: {a.when === 'now' ? `at AQI ${a.aqi} (${category(a.aqi)}) now` : `forecast to reach AQI ${a.aqi} (${category(a.aqi)}) around ${t(a.time)}`}. Your level for this place is AQI {p.alertAt}.</li>
          ))}</ul>
          {!profile.notify && <Link to="/settings#alerts" className="link text-sm inline-flex items-center gap-1.5"><BellIcon className="w-4 h-4" />Get a browser notification while GeoTrace is open</Link>}
        </div>
      )}

      {ready && ready.places.length > 0 && (
        <ul className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">{ready.places.map((p, i) => {
          const air = ready.airs[i];
          const missing = !air || gap(air.current);
          const b = air && !missing ? briefingFor(air, air.current.us_aqi, profile) : null;
          return (
            <li key={p.key} className="panel p-4 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link to={mapLink(p)} className="font-semibold hover:underline flex items-center gap-1.5">{p.home && <PinIcon className="w-4 h-4 text-brand shrink-0" />}<span className="truncate">{p.name}</span></Link>
                  {b?.aqi != null ? <AqiBadge aqi={b.aqi} short className="text-sm text-muted" /> : <span className="text-sm text-muted">{missing ? 'Data probably missing' : 'No current value'}</span>}
                </div>
                {b?.aqi != null && <span className="font-display text-3xl font-semibold tabular" aria-label={`US AQI ${b.aqi}`}>{b.aqi}</span>}
              </div>
              {missing && <p className="text-sm text-muted">The model returned 0 for every pollutant here, which usually means missing data, so there is no briefing for this place right now.</p>}
              {b && (b.best && b.worst ? (
                <p className="text-[15px]">{b.day === 'tomorrow' ? 'Tomorrow: cleanest' : 'Cleanest'} around <strong>{t(b.best.time.slice(11, 16))}</strong> (AQI {b.best.aqi}), worst around <strong>{t(b.worst.time.slice(11, 16))}</strong> (AQI {b.worst.aqi}).</p>
              ) : <p className="text-sm text-muted">No forecast hours came back for the rest of today.</p>)}
              {b?.line && <div className="rounded-xl bg-sunken px-3 py-2.5"><p className="font-semibold text-[15px]">{b.line}</p><p className="text-sm text-muted mt-0.5">{b.advice}</p></div>}
              {b && profile.activity && !b.window && <p className="text-sm text-muted">No {ACTIVITIES.find(a => a.id === profile.activity)!.ranges.length > 1 ? 'commuting' : 'daytime'} hours are left in the forecast for this.</p>}
              {p.note && <p className="text-sm text-muted italic">{p.note}</p>}
            </li>
          );
        })}</ul>
      )}
      {ready && ready.places.length > 0 && <p className="hint">Copernicus CAMS model forecast via Open-Meteo, local time for each place. {profile.sensitivities.length ? 'Advice is one step more careful for the groups you chose. ' : ''}General guidance, not medical advice.</p>}
    </section>
  );
};
