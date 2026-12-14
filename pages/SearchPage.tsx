import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { currentAqiManyWithTime } from '../services/airData';
import { categoryCounts, filterWorld, worldRows } from '../services/explore';
import { clearHistory, listPlaces, removePlace, savePlace, useSession, type SavedPlace } from '../services/accounts';
import { dotCities, REGIONS, type Region } from '../data/cities';
import type { Place } from '../types';
import { PlaceSearch } from '../components/PlaceSearch';
import { CategoryBars } from '../components/charts';
import { AqiBadge, AqiLegend, ErrorState, PageHeader, Skeleton, StaleNote } from '../components/ui';
import { BookmarkFilledIcon, BookmarkIcon, ClockIcon, CloseIcon } from '../components/icons';
import { useToast } from '../components/Toast';

const mapLink = (p: Place) => `/map?lat=${p.lat.toFixed(4)}&lng=${p.lng.toFixed(4)}&name=${encodeURIComponent(p.name)}`;

/** Find a place, see recent searches, and compare the 50 globe cities right now. */
const SearchPage: React.FC = () => {
  const navigate = useNavigate();
  const session = useSession();
  const toast = useToast();
  const [recent, setRecent] = useState<SavedPlace[]>([]);
  const [saved, setSaved] = useState<SavedPlace[]>([]);
  const [aqis, setAqis] = useState<(number | null)[] | null>(null);
  const [missing, setMissing] = useState<boolean[]>([]);
  const [fresh, setFresh] = useState<{ at: number; stale: boolean } | null>(null);
  const [error, setError] = useState(false);
  const [region, setRegion] = useState<Region | 'All'>('All');
  const [hidden, setHidden] = useState<number[]>([]);
  const [attempt, setAttempt] = useState(0);

  const loadMine = useCallback(() => { listPlaces('history').then(setRecent); listPlaces('saved').then(setSaved); }, []);
  useEffect(loadMine, [session, loadMine]);
  useEffect(() => {
    setError(false); setAqis(null);
    currentAqiManyWithTime(dotCities).then(r => { setAqis(r.aqis); setMissing(r.missing); setFresh({ at: r.fetchedAt, stale: r.stale }); }).catch(() => setError(true));
  }, [attempt]);

  const rows = useMemo(() => (aqis ? worldRows(dotCities, aqis) : []), [aqis]);
  const inRegion = filterWorld(rows, region, []);
  const shown = filterWorld(rows, region, hidden);
  const gaps = dotCities.filter((c, i) => missing[i] && (region === 'All' || c.region === region));

  const savedRow = (p: Place) => saved.find(s => Math.abs(s.lat - p.lat) < 0.005 && Math.abs(s.lng - p.lng) < 0.005);
  const toggleSave = async (p: Place) => {
    try {
      const row = savedRow(p);
      if (row) { await removePlace(row.id); toast(`Removed ${p.name} from saved places.`); }
      else { await savePlace(p); toast(`Saved ${p.name}.`); }
      setSaved(await listPlaces('saved'));
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not save.', 'error'); }
  };
  const dropRecent = async (p: SavedPlace) => { await removePlace(p.id); toast(`Removed ${p.name} from recent searches.`); loadMine(); };
  const dropAllRecent = async () => { await clearHistory(); toast('Cleared your recent searches.'); loadMine(); };

  return (
    <>
      <PageHeader title="Search" sub="Find any city, address or coordinates, then open its live report on the map." />
      <div className="max-w-2xl"><PlaceSearch recentWhenEmpty={false} onPick={p => navigate(mapLink(p))} /></div>

      {recent.length > 0 && (
        <section aria-labelledby="recent-h" className="mt-8">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h2 id="recent-h" className="h-section">Recent searches</h2>
            <button onClick={dropAllRecent} className="btn btn-ghost btn-sm">Clear all</button>
          </div>
          <ul className="flex flex-wrap gap-2">{recent.slice(0, 10).map(p => (
            <li key={p.id} className="inline-flex items-stretch rounded-xl border border-line bg-surface max-w-[20rem]">
              <Link to={mapLink(p)} className="inline-flex items-center gap-2 pl-3 pr-2 h-9 text-sm font-semibold min-w-0 hover:text-brand"><ClockIcon className="w-4 h-4 shrink-0 text-muted" /><span className="truncate">{p.name}</span></Link>
              <button onClick={() => dropRecent(p)} className="px-2 text-muted hover:text-danger border-l border-line rounded-r-xl" aria-label={`Remove ${p.name} from recent searches`}><CloseIcon className="w-3.5 h-3.5" /></button>
            </li>
          ))}</ul>
        </section>
      )}

      <section aria-labelledby="world-h" className="mt-12">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-4">
          <div><h2 id="world-h" className="h-section">The world right now</h2><p className="text-muted mt-1">Live US AQI for 50 large cities, from one Open-Meteo request.</p></div>
          <div className="w-56"><label htmlFor="s-region" className="label">Region</label>
            <select id="s-region" value={region} onChange={e => setRegion(e.target.value as Region | 'All')} className="field h-10"><option value="All">Whole world</option>{REGIONS.map(r => <option key={r}>{r}</option>)}</select>
          </div>
        </div>
        {fresh && <StaleNote at={fresh.at} stale={fresh.stale} onRetry={() => setAttempt(a => a + 1)} className="mb-4" />}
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
                      <td className="pr-4 text-right">{savedRow(p)
                        ? <button onClick={() => toggleSave(p)} aria-pressed="true" className="btn btn-ghost btn-icon h-9 w-9 text-brand" aria-label={`${r.city.name} is saved. Remove it`} title="Saved"><BookmarkFilledIcon className="w-4 h-4" /></button>
                        : <button onClick={() => toggleSave(p)} aria-pressed="false" className="btn btn-ghost btn-icon h-9 w-9" aria-label={`Save ${r.city.name}`} title="Save"><BookmarkIcon className="w-4 h-4" /></button>}</td>
                    </tr>
                  );
                })}
                {gaps.map(c => (
                  <tr key={c.name}>
                    <td className="pl-4"><span className="font-semibold">{c.name}</span><span className="block text-sm text-muted">{c.country}</span></td>
                    <td colSpan={3} className="text-sm text-muted pr-4">Data probably missing: the model returned 0 for every pollutant.</td>
                  </tr>
                ))}</tbody>
              </table>
              {shown.length === 0 && !gaps.length && <p className="p-4 text-muted">No cities match this region and these categories.</p>}
            </div>
          </div>
        )}
      </section>
    </>
  );
};

export default SearchPage;
