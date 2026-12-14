import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { currentAqiMany } from '../services/airData';
import { clearHistory, listPlaces, removePlace, type SavedPlace } from '../services/accounts';
import { saveProfile, useProfile } from '../services/profile';
import type { Place } from '../types';
import { AqiBadge, EmptyState, PageHeader, Skeleton } from '../components/ui';
import { BookmarkIcon, ChartIcon, GlobeIcon, PinIcon, TrashIcon } from '../components/icons';
import { useToast } from '../components/Toast';

const q = (p: Place) => `lat=${p.lat.toFixed(4)}&lng=${p.lng.toFixed(4)}&name=${encodeURIComponent(p.name)}`;

/** Saved places with their live AQI, and the places you looked at recently. Only the signed-in person's. */
const SavedPage: React.FC = () => {
  const toast = useToast();
  const profile = useProfile();
  const [saved, setSaved] = useState<(SavedPlace & { aqi: number | null })[] | null>(null);
  const [history, setHistory] = useState<SavedPlace[] | null>(null);
  const [liveFailed, setLiveFailed] = useState(false);

  const load = useCallback(async () => {
    const [s, h] = await Promise.all([listPlaces('saved'), listPlaces('history')]);
    setHistory(h);
    if (!s.length) return setSaved([]);
    try {
      const aqis = await currentAqiMany(s);
      setSaved(s.map((p, i) => ({ ...p, aqi: aqis[i] == null ? null : Math.round(aqis[i]!) })));
      setLiveFailed(false);
    } catch {
      setSaved(s.map(p => ({ ...p, aqi: null })));
      setLiveFailed(true);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const remove = async (p: SavedPlace) => { await removePlace(p.id); toast(`Removed ${p.name}.`); load(); };

  return (
    <>
      <PageHeader title="Saved places" sub="Places you saved, with their air right now. They are kept for your account in this browser." />
      {saved === null && <div className="space-y-2"><Skeleton className="h-16" /><Skeleton className="h-16" /></div>}
      {saved?.length === 0 && <EmptyState icon={<BookmarkIcon className="w-6 h-6" />} title="Nothing saved yet" body="Open a place on the map, in Search or in a report and choose Save place." action={<Link to="/map" className="btn btn-primary btn-sm"><GlobeIcon className="w-4 h-4" />Open the map</Link>} />}
      {liveFailed && <p role="status" className="mb-3 text-[15px] text-muted">Live values could not be loaded just now, so only the names are shown.</p>}
      {!!saved?.length && (
        <ul className="panel divide-y divide-line">{saved.map(p => (
          <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="flex-1 min-w-[12rem]">
              <p className="font-semibold">{p.name}{profile.homeCity && Math.abs(profile.homeCity.lat - p.lat) < 0.01 && Math.abs(profile.homeCity.lng - p.lng) < 0.01 && <span className="ml-2 text-sm font-normal text-muted">Home</span>}</p>
              {p.aqi != null ? <AqiBadge aqi={p.aqi} className="text-sm text-muted" /> : <span className="text-sm text-muted">No live value</span>}
            </div>
            {p.aqi != null && <span className="font-display text-3xl font-semibold tabular w-14 text-right">{p.aqi}</span>}
            <div className="flex flex-wrap gap-1 w-full sm:w-auto -ml-2 sm:ml-0">
              <Link to={`/map?${q(p)}`} className="btn btn-ghost btn-sm" aria-label={`Open ${p.name} on the map`}><GlobeIcon className="w-4 h-4" />Map</Link>
              <Link to={`/data?${q(p)}`} className="btn btn-ghost btn-sm" aria-label={`30-day history for ${p.name}`}><ChartIcon className="w-4 h-4" />History</Link>
              <button onClick={() => { saveProfile({ homeCity: { name: p.name, lat: p.lat, lng: p.lng } }); toast(`${p.name} is now your home place.`); }} className="btn btn-ghost btn-sm" aria-label={`Make ${p.name} your home place`}><PinIcon className="w-4 h-4" />Set as home</button>
              <button onClick={() => remove(p)} className="btn btn-ghost btn-sm text-danger" aria-label={`Remove ${p.name}`}><TrashIcon className="w-4 h-4" />Remove</button>
            </div>
          </li>
        ))}</ul>
      )}

      <section aria-labelledby="hist-h" className="mt-12">
        <div className="flex items-center justify-between mb-3">
          <h2 id="hist-h" className="h-section">Recently viewed</h2>
          {!!history?.length && <button onClick={async () => { await clearHistory(); toast('Cleared your recent places.'); load(); }} className="btn btn-ghost btn-sm">Clear history</button>}
        </div>
        {history?.length === 0 && <p className="text-muted">Places you open on the map appear here (the last 20).</p>}
        {!!history?.length && (
          <ul className="grid sm:grid-cols-2 gap-x-6">{history.map(p => (
            <li key={p.id} className="border-t border-line"><Link to={`/map?${q(p)}`} className="flex justify-between gap-3 py-2.5 hover:text-brand"><span className="truncate">{p.name}</span><time className="text-sm text-muted shrink-0" dateTime={p.at}>{new Date(p.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</time></Link></li>
          ))}</ul>
        )}
      </section>
    </>
  );
};

export default SavedPage;
