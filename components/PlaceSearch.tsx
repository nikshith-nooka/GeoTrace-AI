import React, { useEffect, useId, useRef, useState } from 'react';
import { geocodeLocation, NetworkError } from '../services/geoService';
import { MAX_QUERY, placeName, suggestPlaces } from '../services/airData';
import { listPlaces } from '../services/accounts';
import { dotCities } from '../data/cities';
import type { Place } from '../types';
import { BookmarkIcon, ClockIcon, LocateIcon, MagnifyingGlassIcon, PinIcon } from './icons';
import { ErrorText, Spinner } from './ui';

type Suggestion = Place & { from: 'saved' | 'recent' | 'city' | 'search' };

/**
 * Place search with suggestions (a combobox). Suggestions come from your saved places and recent searches, the
 * 50 built-in cities, and, after a 350 ms pause in typing, the Open-Meteo place-name search. Enter without a
 * highlighted suggestion runs the full search (coordinates, place names, then Nominatim for addresses).
 * "Use my location" asks the browser for your position only when pressed.
 */
export const PlaceSearch: React.FC<{ onPick: (p: Place) => void; placeholder?: string; autoFocus?: boolean; locate?: boolean; compact?: boolean; recentWhenEmpty?: boolean }> = ({ onPick, placeholder = 'Search a city, address or coordinates', autoFocus, locate = true, compact, recentWhenEmpty = true }) => {
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [busy, setBusy] = useState<'search' | 'locate' | null>(null);
  const [error, setError] = useState('');
  const listId = useId();
  const seq = useRef(0);

  useEffect(() => {
    const text = q.trim().toLowerCase();
    const n = ++seq.current;
    setActive(-1);
    let timer: ReturnType<typeof setTimeout> | undefined;
    (async () => {
      const [saved, recent] = await Promise.all([listPlaces('saved'), listPlaces('history')]);
      const local: Suggestion[] = text
        ? [...saved.map(p => ({ ...p, from: 'saved' as const })), ...recent.map(p => ({ ...p, from: 'recent' as const })),
          ...dotCities.map(c => ({ name: `${c.name}, ${c.country}`, lat: c.lat, lng: c.lng, from: 'city' as const }))].filter(p => p.name.toLowerCase().includes(text))
        : recentWhenEmpty ? recent.slice(0, 5).map(p => ({ ...p, from: 'recent' as const })) : [];
      if (n !== seq.current) return;
      setItems(dedupe(local).slice(0, 8));
      if (text.length < 2) return;
      timer = setTimeout(async () => {
        try {
          const remote = await suggestPlaces(text);
          if (n === seq.current) setItems(dedupe([...local, ...remote.map(p => ({ ...p, from: 'search' as const }))]).slice(0, 8));
        } catch { /* suggestions are optional; Enter still searches */ }
      }, 350);
    })();
    return () => clearTimeout(timer);
  }, [q, recentWhenEmpty]);

  const pick = (p: Place) => { setOpen(false); setQ(''); setError(''); onPick({ name: p.name, lat: p.lat, lng: p.lng }); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (active >= 0 && items[active]) return pick(items[active]);
    if (!q.trim() || busy) return;
    setBusy('search'); setError('');
    try {
      const g = await geocodeLocation(q);
      pick({ name: g.foundLocationName, lat: g.lat, lng: g.lng });
    } catch (err) {
      setError(err instanceof NetworkError ? err.message : `No place called "${q.trim()}" was found. Try a city name, or coordinates like 28.61, 77.21.`);
    } finally { setBusy(null); }
  };

  const useLocation = () => {
    if (!('geolocation' in navigator)) return setError('This browser cannot share your location. Search for your city instead.');
    setBusy('locate'); setError('');
    navigator.geolocation.getCurrentPosition(async pos => {
      const { latitude: lat, longitude: lng } = pos.coords;
      const name = await placeName(lat, lng).catch(() => `Your location`);
      setBusy(null);
      pick({ name, lat, lng });
    }, err => {
      setBusy(null);
      setError(err.code === err.PERMISSION_DENIED ? 'Location access was not allowed. Search for your city instead.' : 'Your location could not be found. Search for your city instead.');
    }, { timeout: 10000, maximumAge: 600000 });
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (!open || !items.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => (a + 1) % items.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => (a <= 0 ? items.length - 1 : a - 1)); }
    else if (e.key === 'Escape') { setOpen(false); }
  };

  const icon = (s: Suggestion) => (s.from === 'saved' ? <BookmarkIcon className="w-4 h-4" /> : s.from === 'recent' ? <ClockIcon className="w-4 h-4" /> : <PinIcon className="w-4 h-4" />);

  return (
    <div className="relative w-full">
      <form onSubmit={submit} role="search" className="flex gap-2">
        <div className="relative flex-1">
          <MagnifyingGlassIcon className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
          <input
            type="search" value={q} autoFocus={autoFocus} maxLength={MAX_QUERY}
            onChange={e => { setQ(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} onKeyDown={onKey}
            placeholder={placeholder} aria-label="Search for a place"
            role="combobox" aria-expanded={open && items.length > 0} aria-controls={listId} aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
            className={`field pl-10 ${compact ? 'h-10' : ''} shadow-lift`}
          />
          {busy === 'search' && <Spinner className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-muted" />}
        </div>
        {locate && (
          <button type="button" onClick={useLocation} className={`btn btn-secondary shadow-lift ${compact ? 'h-10 w-10 px-0' : 'btn-icon h-11 w-11'}`} aria-label="Use my location" title="Use my location">
            {busy === 'locate' ? <Spinner /> : <LocateIcon />}
          </button>
        )}
      </form>
      {open && items.length > 0 && (
        <ul id={listId} role="listbox" aria-label="Suggestions" className="absolute z-30 mt-2 left-0 right-0 panel shadow-float py-1.5 max-h-80 overflow-auto app-scroll">
          {items.map((s, i) => (
            <li key={`${s.from}-${s.lat}-${s.lng}`} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              onMouseDown={e => { e.preventDefault(); pick(s); }} onMouseEnter={() => setActive(i)}
              className={`flex items-center gap-3 px-3.5 py-2.5 cursor-pointer ${i === active ? 'bg-sunken' : ''}`}>
              <span className="text-muted">{icon(s)}</span>
              <span className="flex-1 truncate">{s.name}</span>
              <span className="text-xs text-muted">{s.from === 'saved' ? 'Saved' : s.from === 'recent' ? 'Recent' : ''}</span>
            </li>
          ))}
        </ul>
      )}
      {error && <ErrorText className="mt-2 text-sm">{error}</ErrorText>}
    </div>
  );
};

function dedupe(list: Suggestion[]): Suggestion[] {
  const out: Suggestion[] = [];
  for (const s of list) if (!out.some(o => Math.abs(o.lat - s.lat) < 0.02 && Math.abs(o.lng - s.lng) < 0.02)) out.push(s);
  return out;
}
