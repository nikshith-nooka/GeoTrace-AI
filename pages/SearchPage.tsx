import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { currentAqiMany } from '../services/airData';
import { categoryCounts, filterWorld, worldRows } from '../services/explore';
import { listPlaces, savePlace, useSession, type SavedPlace } from '../services/accounts';
import { dotCities, REGIONS, type Region } from '../data/cities';
import type { Place } from '../types';
import { PlaceSearch } from '../components/PlaceSearch';
import { CategoryBars } from '../components/charts';
import { AqiBadge, AqiLegend, ErrorState, PageHeader, Skeleton } from '../components/ui';
import { BookmarkIcon, ClockIcon } from '../components/icons';
import { useToast } from '../components/Toast';

const mapLink = (p: Place) => `/map?lat=${p.lat.toFixed(4)}&lng=${p.lng.toFixed(4)}&name=${encodeURIComponent(p.name)}`;

/** Find a place, see recent searches, and compare the 50 globe cities right now. */
const SearchPage: React.FC = () => {
  const navigate = useNavigate();
  const session = useSession();
  const toast = useToast();
  const [recent, setRecent] = useState<SavedPlace[]>([]);
  const [aqis, setAqis] = useState<(number | null)[] | null>(null);
  const [error, setError] = useState(false);
  const [region, setRegion] = useState<Region | 'All'>('All');
  const [hidden, setHidden] = useState<number[]>([]);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => { listPlaces('history').then(setRecent); }, [session]);
  useEffect(() => {
    setError(false); setAqis(null);
    currentAqiMany(dotCities).then(setAqis).catch(() => setError(true));
  }, [attempt]);

  const rows = useMemo(() => (aqis ? worldRows(dotCities, aqis) : []), [aqis]);
  const inRegion = filterWorld(rows, region, []);
  const shown = filterWorld(rows, region, hidden);

  const save = async (p: Place) => {
    try { await savePlace(p); toast(`Saved ${p.name}.`); } catch (e) { toast(e instanceof Error ? e.message : 'Could not save.', 'error'); }
  };

  return (
    <>
      <PageHeader title="Search" sub="Find any city, address or coordinates, then open its live report on the map." />
      <div className="max-w-2xl"><PlaceSearch autoFocus onPick={p => navigate(mapLink(p))} /></div>

      {recent.length > 0 && (
        <section aria-labelledby="recent-h" className="mt-8">
          <h2 id="recent-h" className="h-section mb-3">Recent</h2>
          <ul className="flex flex-wrap gap-2">{recent.slice(0, 8).map(p => <li key={p.id}><Link to={mapLink(p)} className="btn btn-secondary btn-sm max-w-[18rem]"><ClockIcon className="w-4 h-4 shrink-0" /><span className="truncate">{p.name}</span></Link></li>)}</ul>
        </section>
      )}

      <section aria-labelledby="world-h" className="mt-12">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-4">
          <div><h2 id="world-h" className="h-section">The world right now</h2><p className="text-muted mt-1">Live US AQI for 50 large cities, from one Open-Meteo request.</p></div>
          <div className="w-56"><label htmlFor="s-region" className="label">Region</label>
            <select id="s-region" value={region} onChange={e => setRegion(e.target.value as Region | 'All')} className="field h-10"><option value="All">Whole world</option>{REGIONS.map(r => <option key={r}>{r}</option>)}</select>
          </div>
        </div>
        {error && <ErrorState message="The live city values could not be loaded. Check your connection and try again." onRetry={() => setAttempt(a => a + 1)} />}
        {!aqis && !error && <div className="grid lg:grid-cols-2 gap-6"><Skeleton className="h-64" /><Skeleton className="h-64" /></div>}
        {aqis && (
          <div className="grid lg:grid-cols-[1fr_1.2fr] gap-6 items-start">
            <div className="panel p-5 space-y-3">
              <h3 className="font-semibold">How many cities are in each category</h3>
              <CategoryBars counts={categoryCounts(inRegion.map(r => r.aqi))} unit="cities" caption={`Cities per AQI category, ${region === 'All' ? 'whole world' : region}`} />
              <AqiLegend hidden={hidden} onToggle={l => setHidden(h => (h.includes(l) ? h.filter(x => x !== l) : [...h, l]))} />
              <p className="hint">Tap a category to hide those cities from the list.</p>
            </div>
            <div className="panel overflow-hidden">
              <table className="data-table w-full text-[15px] tabular">
                <caption className="sr-only">Cities by live US AQI, worst first</caption>
                <thead><tr><th className="pl-4">City</th><th>AQI</th><th className="hidden sm:table-cell">Category</th><th className="text-right pr-4"><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>{shown.map(r => {
                  const p = { name: `${r.city.name}, ${r.city.country}`, lat: r.city.lat, lng: r.city.lng };
                  return (
                    <tr key={r.city.name}>
                      <td className="pl-4"><Link to={mapLink(p)} className="font-semibold hover:underline">{r.city.name}</Link><span className="block text-sm text-muted">{r.city.country}</span></td>
                      <td className="font-display text-xl font-semibold">{r.aqi}</td>
                      <td className="hidden sm:table-cell"><AqiBadge aqi={r.aqi} short /></td>
                      <td className="pr-4 text-right"><button onClick={() => save(p)} className="btn btn-ghost btn-icon h-9 w-9" aria-label={`Save ${r.city.name}`}><BookmarkIcon className="w-4 h-4" /></button></td>
                    </tr>
                  );
                })}</tbody>
              </table>
              {shown.length === 0 && <p className="p-4 text-muted">No cities match this region and these categories.</p>}
            </div>
          </div>
        )}
      </section>
    </>
  );
};

export default SearchPage;
