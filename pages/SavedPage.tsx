import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { currentAqiManyWithTime } from '../services/airData';
import { clearHistory, displayName, listPlaces, movePlace, removePlace, updatePlace, type SavedPlace } from '../services/accounts';
import { ALERT_LEVELS, saveProfile, useProfile } from '../services/profile';
import type { Place } from '../types';
import { AqiBadge, EmptyState, PageHeader, Skeleton, StaleNote } from '../components/ui';
import { ArrowDownIcon, ArrowUpIcon, BellIcon, BookmarkIcon, ChartIcon, EditIcon, GlobeIcon, PinIcon, TrashIcon } from '../components/icons';
import { useToast } from '../components/Toast';

// The comparison draws charts (Recharts), so it loads only when asked for.
const SavedComparison = lazy(() => import('../components/SavedComparison'));

const q = (p: Place) => `lat=${p.lat.toFixed(4)}&lng=${p.lng.toFixed(4)}&name=${encodeURIComponent(p.name)}`;

/** Saved places with their live AQI, your own names, notes and alert levels, a comparison, and recent places. */
const SavedPage: React.FC = () => {
  const toast = useToast();
  const profile = useProfile();
  const [saved, setSaved] = useState<SavedPlace[] | null>(null);
  const [aqis, setAqis] = useState<{ values: (number | null)[]; missing: boolean[]; at: number; stale: boolean } | null>(null);
  const [history, setHistory] = useState<SavedPlace[] | null>(null);
  const [liveFailed, setLiveFailed] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [comparing, setComparing] = useState(false);

  const load = useCallback(async () => {
    const [s, h] = await Promise.all([listPlaces('saved'), listPlaces('history')]);
    setHistory(h);
    setSaved(s);
    if (!s.length) return;
    try {
      const r = await currentAqiManyWithTime(s);
      setAqis({ values: r.aqis, missing: r.missing, at: r.fetchedAt, stale: r.stale });
      setLiveFailed(false);
    } catch {
      setAqis(null);
      setLiveFailed(true);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const aqiOf = (i: number) => (aqis?.values[i] == null ? null : Math.round(aqis.values[i]!));
  const remove = async (p: SavedPlace) => { await removePlace(p.id); toast(`Removed ${displayName(p)}.`); load(); };
  const move = async (p: SavedPlace, step: -1 | 1) => { await movePlace(p.id, step); await load(); document.getElementById(`move-${p.id}-${step}`)?.focus(); };
  const isHome = (p: Place) => !!profile.homeCity && Math.abs(profile.homeCity.lat - p.lat) < 0.01 && Math.abs(profile.homeCity.lng - p.lng) < 0.01;

  return (
    <>
      <PageHeader title="Saved places" sub="Your places with their air right now. Give them your own names and notes, set an alert level for each, and put them in your order." />
      {saved === null && <div className="space-y-2"><Skeleton className="h-16" /><Skeleton className="h-16" /></div>}
      {saved?.length === 0 && <EmptyState icon={<BookmarkIcon className="w-6 h-6" />} title="Nothing saved yet" body="Open a place on the map, in Search or in a report and choose Save place." action={<Link to="/map" className="btn btn-primary btn-sm"><GlobeIcon className="w-4 h-4" />Open the map</Link>} />}
      {liveFailed && <p role="status" className="mb-3 text-[15px] text-muted">Live values could not be loaded just now, so only the names are shown.</p>}
      {aqis && <StaleNote at={aqis.at} stale={aqis.stale} onRetry={load} className="mb-3" />}

      {!!saved?.length && (
        <ol className="panel divide-y divide-line">{saved.map((p, i) => {
          const aqi = aqiOf(i);
          return (
            <li key={p.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex flex-col -my-1">
                  <button id={`move-${p.id}--1`} onClick={() => move(p, -1)} disabled={i === 0} className="btn btn-ghost btn-icon h-7 w-7 disabled:opacity-30" aria-label={`Move ${displayName(p)} up`}><ArrowUpIcon className="w-4 h-4" /></button>
                  <button id={`move-${p.id}-1`} onClick={() => move(p, 1)} disabled={i === saved.length - 1} className="btn btn-ghost btn-icon h-7 w-7 disabled:opacity-30" aria-label={`Move ${displayName(p)} down`}><ArrowDownIcon className="w-4 h-4" /></button>
                </div>
                <div className="flex-1 min-w-[12rem]">
                  <p className="font-semibold">{displayName(p)}{isHome(p) && <span className="ml-2 text-sm font-normal text-muted">Home</span>}</p>
                  {p.label && <p className="text-sm text-muted truncate">{p.name}</p>}
                  {aqi != null ? <AqiBadge aqi={aqi} className="text-sm text-muted" /> : <span className="text-sm text-muted">{aqis?.missing[i] ? 'Data probably missing' : aqis || liveFailed ? 'No live value' : 'Loading…'}</span>}
                  {p.note && <p className="text-sm mt-1 italic">{p.note}</p>}
                  <p className="text-xs text-muted mt-1 flex items-center gap-1"><BellIcon className="w-3.5 h-3.5" />Alert at AQI {p.alertAt ?? profile.alertAt}{p.alertAt ? '' : ' (your usual level)'}</p>
                </div>
                {aqi != null && <span className="font-display text-3xl font-semibold tabular w-14 text-right">{aqi}</span>}
                <div className="flex flex-wrap gap-1 w-full sm:w-auto -ml-2 sm:ml-0">
                  <Link to={`/map?${q(p)}`} className="btn btn-ghost btn-sm" aria-label={`Open ${displayName(p)} on the map`}><GlobeIcon className="w-4 h-4" />Map</Link>
                  <Link to={`/data?${q(p)}`} className="btn btn-ghost btn-sm" aria-label={`30-day history for ${displayName(p)}`}><ChartIcon className="w-4 h-4" />History</Link>
                  <button onClick={() => setEditing(editing === p.id ? null : p.id)} aria-expanded={editing === p.id} className="btn btn-ghost btn-sm" aria-label={`Edit name, note and alert for ${displayName(p)}`}><EditIcon className="w-4 h-4" />Edit</button>
                  {!isHome(p) && <button onClick={() => { saveProfile({ homeCity: { name: p.name, lat: p.lat, lng: p.lng } }); toast(`${displayName(p)} is now your home place.`); }} className="btn btn-ghost btn-sm" aria-label={`Make ${displayName(p)} your home place`}><PinIcon className="w-4 h-4" />Set as home</button>}
                  <button onClick={() => remove(p)} className="btn btn-ghost btn-sm text-danger" aria-label={`Remove ${displayName(p)}`}><TrashIcon className="w-4 h-4" />Remove</button>
                </div>
              </div>
              {editing === p.id && <EditPlace place={p} usual={profile.alertAt} onDone={async changed => { setEditing(null); if (changed) { toast('Saved your changes.'); await load(); } }} />}
            </li>
          );
        })}</ol>
      )}

      {saved && saved.length >= 2 && (
        <section aria-labelledby="cmp-h" className="mt-10">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div><h2 id="cmp-h" className="h-section">Compare your places</h2><p className="text-muted text-[15px]">Now and over the last 30 days.</p></div>
            {!comparing && <button onClick={() => setComparing(true)} className="btn btn-secondary btn-sm"><ChartIcon className="w-4 h-4" />Compare</button>}
          </div>
          {comparing && <Suspense fallback={<Skeleton className="h-64" />}><SavedComparison places={saved} /></Suspense>}
        </section>
      )}

      <section aria-labelledby="hist-h" className="mt-12">
        <div className="flex items-center justify-between mb-3">
          <h2 id="hist-h" className="h-section">Recently viewed</h2>
          {!!history?.length && <button onClick={async () => { await clearHistory(); toast('Cleared your recent places.'); load(); }} className="btn btn-ghost btn-sm">Clear all</button>}
        </div>
        {history?.length === 0 && <p className="text-muted">Places you open on the map appear here (the last 20).</p>}
        {!!history?.length && (
          <ul className="grid sm:grid-cols-2 gap-x-6">{history.map(p => (
            <li key={p.id} className="border-t border-line flex items-center gap-2">
              <Link to={`/map?${q(p)}`} className="flex-1 min-w-0 flex justify-between gap-3 py-2.5 hover:text-brand"><span className="truncate">{p.name}</span><time className="text-sm text-muted shrink-0" dateTime={p.at}>{new Date(p.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</time></Link>
              <button onClick={async () => { await removePlace(p.id); load(); }} className="btn btn-ghost btn-icon h-8 w-8 text-muted" aria-label={`Remove ${p.name} from recently viewed`}><TrashIcon className="w-4 h-4" /></button>
            </li>
          ))}</ul>
        )}
      </section>
    </>
  );
};

/** Your name for a place, a short note and its own alert level. */
const EditPlace: React.FC<{ place: SavedPlace; usual: number; onDone: (changed: boolean) => void }> = ({ place, usual, onDone }) => {
  const [label, setLabel] = useState(place.label ?? '');
  const [note, setNote] = useState(place.note ?? '');
  const [alertAt, setAlertAt] = useState<number | ''>(place.alertAt ?? '');
  const id = `edit-${place.id}`;
  return (
    <form className="mt-3 grid gap-3 sm:grid-cols-2 rounded-card bg-sunken p-4" onSubmit={async e => { e.preventDefault(); await updatePlace(place.id, { label, note, alertAt: alertAt === '' ? null : alertAt }); onDone(true); }}>
      <div><label htmlFor={`${id}-label`} className="label">Your name for it</label><input id={`${id}-label`} value={label} maxLength={60} onChange={e => setLabel(e.target.value)} placeholder={place.name} className="field h-10" /></div>
      <div><label htmlFor={`${id}-alert`} className="label">Alert level for this place</label>
        <select id={`${id}-alert`} value={alertAt} onChange={e => setAlertAt(e.target.value ? Number(e.target.value) : '')} className="field h-10">
          <option value="">My usual level (AQI {usual})</option>
          {ALERT_LEVELS.map(a => <option key={a.aqi} value={a.aqi}>{a.label} ({a.hint})</option>)}
        </select>
      </div>
      <div className="sm:col-span-2"><label htmlFor={`${id}-note`} className="label">Note</label><textarea id={`${id}-note`} value={note} maxLength={280} rows={2} onChange={e => setNote(e.target.value)} placeholder="For example: my parents' flat, window faces the main road" className="field py-2 h-auto" /><p className="hint mt-1">{280 - note.length} characters left. Kept in this browser only.</p></div>
      <div className="sm:col-span-2 flex gap-2"><button type="submit" className="btn btn-primary btn-sm">Save changes</button><button type="button" onClick={() => onDone(false)} className="btn btn-ghost btn-sm">Cancel</button></div>
    </form>
  );
};

export default SavedPage;
