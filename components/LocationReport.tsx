import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Facility, LocationAnalysisResult } from '../types';
import { nearbyFacilities, NetworkError } from '../services/geoService';
import { WHO } from '../services/aqi';
import { timesGuideline } from '../services/explore';
import { alertFor, formatDistance, formatHour, localiseTimes, useProfile } from '../services/profile';
import { findSaved, removePlace, savePlace, useSession } from '../services/accounts';
import { AlertBanner, Advice, AqiBadge, ErrorState, HazardTitle, HourBars, MISSING_TINT, MissingReading, PollutantLink, Skeleton, Source, StaleNote, tint } from './ui';
import { BookmarkFilledIcon, BookmarkIcon, ChartIcon, CrossIcon, LeafIcon } from './icons';
import { useToast } from './Toast';

const GUIDE: Record<string, number> = { 'PM2.5': WHO.pm2_5.day, PM10: WHO.pm10.day, 'O₃': WHO.ozone.eightHour, 'NO₂': WHO.nitrogen_dioxide.day, 'SO₂': WHO.sulphur_dioxide.day };

interface Props {
  result: LocationAnalysisResult;
  imageUrl: string | null;
  coords: { lat: number; lng: number };
  onFacilitiesFound: (facilities: Facility[]) => void;
  titleId?: string;
  onRetry?: () => void;
}

/** The report for one point: live AQI, what it means for you, the next 24 hours, pollutants, and nearby places. */
export const LocationReport: React.FC<Props> = ({ result, coords, onFacilitiesFound, titleId, onRetry }) => {
  const profile = useProfile();
  const toast = useToast();
  // Places load on their own, so a busy places server never holds up the air report.
  const [facilities, setFacilities] = useState(result.facilities);
  const [placesState, setPlacesState] = useState<'idle' | 'loading' | 'error'>(result.facilitiesPending ? 'loading' : 'idle');
  const [placesError, setPlacesError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [imgOk, setImgOk] = useState(true);
  const session = useSession();
  const [savedId, setSavedId] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    findSaved(coords).then(s => live && setSavedId(s?.id ?? null)).catch(() => {});
    return () => { live = false; };
  }, [coords.lat, coords.lng, session]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setFacilities(result.facilities); setPlacesState(result.facilitiesPending ? 'loading' : 'idle'); setImgOk(true); }, [result]);
  useEffect(() => {
    if (!result.facilitiesPending && attempt === 0) return;
    let live = true;
    setPlacesState('loading');
    nearbyFacilities(coords.lat, coords.lng)
      .then(r => { if (live) { setFacilities(r.facilities); setPlacesState('idle'); } })
      .catch(e => { if (live) { setPlacesError(e instanceof NetworkError ? e.message : 'Nearby places could not be loaded.'); setPlacesState('error'); } });
    return () => { live = false; };
  }, [result, coords.lat, coords.lng, attempt]);
  useEffect(() => { onFacilitiesFound(facilities); }, [facilities, onFacilitiesFound]);

  const hours = result.hourly ?? [];
  const gap = !!result.dataGap; // every pollutant 0: no AQI is shown
  const alert = alertFor(result.aqi, hours, profile.alertAt);
  const best = hours.reduce<{ time: string; aqi: number } | null>((b, h) => (!b || h.aqi < b.aqi ? h : b), null);

  const save = async () => {
    try {
      if (savedId != null) { await removePlace(savedId); setSavedId(null); toast(`Removed ${result.locationName} from saved places.`); return; }
      setSavedId((await savePlace({ name: result.locationName, lat: coords.lat, lng: coords.lng })).id);
      toast(`Saved ${result.locationName}.`);
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not save this place.', 'error'); }
  };

  return (
    <article className="flex flex-col">
      <div className="px-5 pt-5 pb-6 space-y-4" style={{ background: gap ? MISSING_TINT : tint(result.aqi) }}>
        <h2 id={titleId} tabIndex={-1} className="font-display text-2xl font-semibold leading-tight pr-12 outline-none" style={{ textWrap: 'balance' }}>{result.locationName}</h2>
        {gap ? <MissingReading /> : (
        <div className="flex items-end gap-4">
          <p className="font-display text-[4.5rem] leading-[0.85] font-semibold tabular" aria-label={`US AQI ${result.aqi}`}>{result.aqi}</p>
          <div className="pb-1">
            <p className="text-sm text-ink/75">US AQI now</p>
            <AqiBadge aqi={result.aqi} className="font-semibold text-[17px]" />
          </div>
        </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button onClick={save} aria-pressed={savedId != null} className="btn btn-secondary btn-sm">{savedId != null ? <><BookmarkFilledIcon className="w-4 h-4 text-brand" />Saved</> : <><BookmarkIcon className="w-4 h-4" />Save place</>}</button>
          <Link to={`/data?lat=${coords.lat.toFixed(4)}&lng=${coords.lng.toFixed(4)}&name=${encodeURIComponent(result.locationName)}`} className="btn btn-secondary btn-sm"><ChartIcon className="w-4 h-4" />30-day history</Link>
        </div>
      </div>

      <div className="p-5 space-y-7">
        <StaleNote at={result.fetchedAt} stale={result.stale} onRetry={onRetry} />
        {!gap && <AlertBanner alert={alert} profile={profile} />}
        {!gap && <section aria-labelledby="r-you"><h3 id="r-you" className="h-section mb-2">For you</h3><Advice aqi={result.aqi} profile={profile} /></section>}

        <section aria-labelledby="r-hours">
          <h3 id="r-hours" className="h-section mb-3">Next 24 hours</h3>
          {gap ? <p className="text-muted">No forecast is shown while the model's data looks missing.</p> : <HourBars hours={hours} clock={profile.clock} label={`Hourly AQI forecast for ${result.locationName}`} />}
          {!gap && best && best.aqi < result.aqi && <p className="mt-3 text-[15px]">The cleanest air in the next 24 hours looks like around {formatHour(best.time, profile.clock)} (AQI {best.aqi}).</p>}
        </section>

        <section aria-labelledby="r-poll">
          <h3 id="r-poll" className="h-section mb-1">Pollutants now</h3>
          <table className="data-table w-full text-[15px] tabular">
            <thead><tr><th>Pollutant</th><th>µg/m³</th><th>WHO guideline</th></tr></thead>
            <tbody>{result.pollutants.map(p => {
              if (p.value == null) return <tr key={p.name}><td className="font-semibold"><PollutantLink name={p.name} /></td><td className="text-muted">No data</td><td className="text-muted">{GUIDE[p.name] ?? ''}</td></tr>;
              const g = GUIDE[p.name], over = g != null && p.value > g;
              return <tr key={p.name}><td className="font-semibold"><PollutantLink name={p.name} /></td><td>{p.value}</td><td className={over ? 'text-danger font-semibold' : 'text-muted'}>{g == null ? '' : over ? `${timesGuideline(p.value / g)} ${g}` : `below ${g}`}</td></tr>;
            })}</tbody>
          </table>
        </section>

        <section aria-labelledby="r-watch">
          <h3 id="r-watch" className="h-section mb-2">Things to watch</h3>
          {gap ? <p className="text-muted">Not checked while the data is probably missing.</p> : result.hazards.length ? (
            <ul className="space-y-3">{result.hazards.map(h => <li key={h.title}><HazardTitle title={h.title} /><p className="text-[15px] text-muted">{localiseTimes(h.description, profile.clock)}</p></li>)}</ul>
          ) : <p className="text-muted">Nothing is above the WHO guideline levels right now.</p>}
        </section>

        <section aria-labelledby="r-near" aria-busy={placesState === 'loading'}>
          <h3 id="r-near" className="h-section mb-2">Nearby hospitals, clinics and parks</h3>
          {placesState === 'loading' && (
            <div className="space-y-2" aria-label="Loading nearby places">
              <p className="text-sm text-muted">Looking up OpenStreetMap. The free map servers can take a few seconds.</p>
              {[0, 1, 2].map(i => <Skeleton key={i} className="h-12" />)}
            </div>
          )}
          {placesState === 'error' && <ErrorState message={placesError} onRetry={() => setAttempt(a => a + 1)} />}
          {placesState === 'idle' && facilities.length === 0 && <p className="text-muted">No named hospitals, clinics or parks were found within a few kilometres.</p>}
          {placesState === 'idle' && facilities.length > 0 && (
            <ul className="divide-y divide-line">{facilities.map(f => (
              <li key={f.name + f.lat} className="flex items-center gap-3 py-2.5">
                <span className={`w-8 h-8 rounded-lg grid place-items-center ${f.type === 'Park' ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'}`}>{f.type === 'Park' ? <LeafIcon className="w-4 h-4" /> : <CrossIcon className="w-4 h-4" />}</span>
                <span className="flex-1 min-w-0"><span className="block truncate font-semibold">{f.name}</span><span className="text-sm text-muted">{f.type}{f.km != null ? `, ${formatDistance(f.km, profile.distance)} away` : f.distance ? `, ${f.distance} away` : ''}</span></span>
              </li>
            ))}</ul>
          )}
        </section>

        {result.locationImageUrl && imgOk && (
          <figure>
            <img src={result.locationImageUrl} onError={() => setImgOk(false)} alt={`Satellite picture of the area around ${result.locationName}`} className="w-full aspect-video object-cover rounded-card border border-line" loading="lazy" />
            <figcaption className="text-xs text-muted mt-1.5">About 3 km across. Imagery © Esri, Maxar, Earthstar Geographics.</figcaption>
          </figure>
        )}
        <Source updated={result.updated} clock={profile.clock} />
      </div>
    </article>
  );
};
