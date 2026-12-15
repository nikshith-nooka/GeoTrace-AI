import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Globe, { type GlobeMethods } from 'react-globe.gl';
import { useSearchParams } from 'react-router-dom';
import { analyzeLocationByCoordinates, getCityHealthSnapshot, NetworkError } from '../services/geoService';
import { currentAqiManyWithTime } from '../services/airData';
import { timeAgo } from '../services/http';
import { aqiColor, category } from '../services/aqi';
import { categoryCounts, filterWorld, worldRows, type WorldRow } from '../services/explore';
import { addHistory } from '../services/accounts';
import { parsePoint } from '../services/discover';
import { saveProfile, useProfile } from '../services/profile';
import type { CityHealthSnapshot, Facility, LocationAnalysisResult, Place } from '../types';
import { dotCities, majorCities, REGIONS, type City, type Region } from '../data/cities';
import { LocationReport } from '../components/LocationReport';
import { CityHealthReport } from '../components/CityHealthReport';
import { PlaceSearch } from '../components/PlaceSearch';
import { resolvedTheme } from '../components/AppShell';
import { AqiBadge, AqiLegend, ErrorState, Skeleton, useOnline } from '../components/ui';
import { CloseIcon, GlobeIcon, LayersIcon, ListIcon, MinusIcon, PlusIcon, ResetIcon } from '../components/icons';

const friendly = (err: unknown, fallback: string) => (err instanceof NetworkError ? err.message : fallback);
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`); // tooltip HTML: names come from outside services
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const hasWebGL = () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } };

type Panel =
  | { kind: 'location'; coords: Place; result?: { result: LocationAnalysisResult; imageUrl: string | null }; error?: string }
  | { kind: 'city'; city: City; snapshot?: CityHealthSnapshot; error?: string };

interface Layers { dots: boolean; labels: boolean; places: boolean; tiles: boolean }

/** The map workspace: the 3D globe (or an accessible list), search, layers, controls and the report panel. */
const GlobePage: React.FC = () => {
  const profile = useProfile();
  const [params, setParams] = useSearchParams();
  const globeEl = useRef<GlobeMethods | undefined>(undefined);
  const wrap = useRef<HTMLDivElement>(null);
  const outer = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [webgl] = useState(hasWebGL);
  const [view, setView] = useState<'globe' | 'list'>(() => (hasWebGL() ? 'globe' : 'list'));
  const [aqis, setAqis] = useState<(number | null)[] | null>(null);
  const [dotsError, setDotsError] = useState(false);
  const [missing, setMissing] = useState<boolean[]>([]); // cities whose every pollutant read 0
  const [dotsOld, setDotsOld] = useState<number | null>(null); // when the city values are an old saved copy
  const [panel, setPanel] = useState<Panel | null>(null);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [layers, setLayers] = useState<Layers>({ dots: true, labels: true, places: true, tiles: true });
  const [hidden, setHidden] = useState<number[]>([]);
  const [region, setRegion] = useState<Region | 'All'>('All');
  const [layersOpen, setLayersOpen] = useState(false);
  const [hoverLabel, setHoverLabel] = useState<City | null>(null);
  const reqSeq = useRef(0);
  const online = useOnline();
  const titleId = 'report-title';

  // With a report open, move the globe so the chosen place sits in the part of the screen the report leaves free:
  // left of the side panel, or above the bottom sheet on phones (sheet: 78% of the height, above the 3.5rem tab bar).
  // The globe's box grows past the opposite edge by twice the shift, so its centre moves and no gap opens.
  const shift = !panel || view !== 'globe' || size.width === 0 ? { x: 0, y: 0 }
    : size.width < 768 ? { x: 0, y: -Math.max(0, size.height / 2 - Math.max(0, size.height * 0.22 - 56) / 2) }
    : { x: -(420 + 16) / 2, y: 0 };

  const night = profile.mapTheme === 'night' || (profile.mapTheme === 'auto' && resolvedTheme(profile.theme) === 'dark');
  const mobile = size.width > 0 && size.width < 768;

  // Size the canvas to the page's map area (the globe box itself grows when a report is open, see shift).
  useEffect(() => {
    const el = outer.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ width: el.offsetWidth, height: el.offsetHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [view]);

  // Live AQI for the 50 cities: one request, shared with Search through the request cache.
  useEffect(() => {
    currentAqiManyWithTime(dotCities).then(r => { setAqis(r.aqis); setMissing(r.missing); setDotsOld(r.stale ? r.fetchedAt : null); }).catch(() => setDotsError(true));
  }, []);

  const rows = useMemo(() => (aqis ? worldRows(dotCities, aqis) : []), [aqis]);
  const shownRows = useMemo(() => filterWorld(rows, region, hidden), [rows, region, hidden]);
  const gaps = dotCities.filter((c, i) => missing[i] && (region === 'All' || c.region === region)).length;

  // Keep the GPU quiet when the tab is hidden; cap the pixel ratio on phones.
  useEffect(() => {
    const onVis = () => { const g = globeEl.current; if (!g) return; document.hidden ? g.pauseAnimation() : g.resumeAnimation(); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  const onReady = () => {
    const g = globeEl.current;
    if (!g) return;
    g.renderer().setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2));
    // A deep link can ask to fly before the globe exists; go there instead of the default view.
    g.pointOfView(flyTo.current ?? { altitude: mobile ? 2.8 : 2.2 }, reduceMotion() ? 0 : 800);
  };
  const flyTo = useRef<{ lat: number; lng: number; altitude: number } | null>(null);
  const fly = (lat: number, lng: number, altitude: number) => { flyTo.current = { lat, lng, altitude }; globeEl.current?.pointOfView(flyTo.current, reduceMotion() ? 0 : 1000); };

  const openLocation = useCallback(async (p: Place, named = true) => {
    const n = ++reqSeq.current;
    fly(p.lat, p.lng, 0.45);
    setFacilities([]);
    setPanel({ kind: 'location', coords: p });
    try {
      const res = await analyzeLocationByCoordinates(p.lat, p.lng, 'English', named ? p.name : undefined);
      if (n !== reqSeq.current) return; // a newer pick replaced this one
      setPanel({ kind: 'location', coords: p, result: { result: res.analysis, imageUrl: res.imageUrl } });
      addHistory({ name: res.analysis.locationName, lat: p.lat, lng: p.lng }).catch(() => {});
    } catch (err) {
      if (n === reqSeq.current) setPanel({ kind: 'location', coords: p, error: friendly(err, 'The air quality for this spot could not be loaded.') });
    }
  }, []);

  const openCity = useCallback(async (city: City) => {
    const n = ++reqSeq.current;
    fly(city.lat, city.lng, 0.4);
    setFacilities([]);
    setPanel({ kind: 'city', city });
    try {
      const snapshot = await getCityHealthSnapshot(city.name, city.country, 'English');
      if (n === reqSeq.current) setPanel({ kind: 'city', city, snapshot });
    } catch (err) {
      if (n === reqSeq.current) setPanel({ kind: 'city', city, error: friendly(err, "This city's 30-day report could not be loaded.") });
    }
  }, []);

  // Deep link: /map?lat=..&lng=..&name=..
  useEffect(() => {
    const p = parsePoint(params); // validated and cleaned (services/discover.ts)
    if (p) {
      openLocation(p, !!p.name);
      setParams({}, { replace: true });
    }
  }, [params, openLocation, setParams]);

  const close = useCallback(() => {
    reqSeq.current++;
    setPanel(null);
    setFacilities([]);
    const g = globeEl.current;
    if (g) g.pointOfView({ ...g.pointOfView(), altitude: mobile ? 2.8 : 2.2 }, reduceMotion() ? 0 : 800);
  }, [mobile]);

  useEffect(() => {
    if (!panel) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panel, close]);
  useEffect(() => {
    if (panel && (panel.kind === 'location' ? panel.result : panel.snapshot)) document.getElementById(titleId)?.focus({ preventScroll: true });
  }, [panel]);

  const zoom = (f: number) => { const g = globeEl.current; if (!g) return; const p = g.pointOfView(); g.pointOfView({ ...p, altitude: Math.min(4, Math.max(0.12, p.altitude * f)) }, reduceMotion() ? 0 : 400); };

  type Pt = { lat: number; lng: number; color: string; r: number; tip: string; row?: WorldRow };
  const points = useMemo<Pt[]>(() => [
    ...(layers.dots ? shownRows.map(r => ({ lat: r.city.lat, lng: r.city.lng, color: aqiColor(r.aqi), r: 0.55, row: r, tip: `<b>${esc(r.city.name)}</b><br>US AQI ${r.aqi}, ${esc(category(r.aqi))}` })) : []),
    ...(layers.places ? facilities.map(f => ({ lat: f.lat, lng: f.lng, color: '#2443b0', r: 0.12, tip: `<b>${esc(f.name)}</b><br>${f.type}` })) : []),
  ], [layers.dots, layers.places, shownRows, facilities]);
  const rings = panel?.kind === 'location' ? [panel.coords] : panel?.kind === 'city' ? [panel.city] : [];
  const onFacilities = useCallback((f: Facility[]) => setFacilities(f), []);

  const sheet = panel && (
    <aside aria-labelledby={titleId} className={`absolute z-30 bg-surface text-ink shadow-float flex flex-col overflow-hidden
      inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] lg:bottom-4 h-[78dvh] rounded-t-2xl md:inset-x-auto md:top-4 md:right-4 md:h-auto md:w-[420px] md:rounded-card border border-line sheet-in`}>
      <div className="md:hidden mx-auto mt-2 h-1.5 w-10 rounded-full bg-line" aria-hidden="true" />
      <button onClick={close} className="absolute top-3 right-3 z-10 btn btn-secondary btn-icon h-9 w-9 shadow-lift" aria-label="Close the report"><CloseIcon className="w-4 h-4" /></button>
      <div className="flex-1 overflow-y-auto app-scroll">
        {panel.kind === 'location' && !panel.result && !panel.error && <ReportSkeleton title={panel.coords.name} />}
        {panel.kind === 'city' && !panel.snapshot && !panel.error && <ReportSkeleton title={panel.city.name} />}
        {panel.error && <div className="p-5 pt-14 space-y-3"><h2 id={titleId} tabIndex={-1} className="h-section outline-none">{panel.kind === 'city' ? panel.city.name : panel.coords.name || 'This spot'}</h2><ErrorState message={panel.error} onRetry={() => (panel.kind === 'city' ? openCity(panel.city) : openLocation(panel.coords, !!panel.coords.name))} /></div>}
        {panel.kind === 'location' && panel.result && <LocationReport result={panel.result.result} imageUrl={panel.result.imageUrl} coords={panel.coords} onFacilitiesFound={onFacilities} titleId={titleId} onRetry={() => openLocation(panel.coords, !!panel.coords.name)} />}
        {panel.kind === 'city' && panel.snapshot && <CityHealthReport snapshot={panel.snapshot} titleId={titleId} />}
      </div>
    </aside>
  );

  return (
    <div ref={outer} className="absolute inset-0 overflow-hidden" style={{ background: night ? '#05080a' : '#dfe8e5' }}>
      {view === 'globe' && (
        <div ref={wrap} className="absolute inset-0" style={{ left: shift.x * 2, top: shift.y * 2 }} role="img" aria-label="Interactive 3D globe. Drag to turn it, scroll or pinch to zoom, tap a place for its air. For keyboard and screen readers, use the search or the list view.">
          {size.width > 0 && (
            <Globe
              ref={globeEl}
              width={size.width - shift.x * 2}
              height={size.height - shift.y * 2}
              globeImageUrl={`${import.meta.env.BASE_URL}img/${night ? 'earth-night.jpg' : 'earth-blue-marble.jpg'}`}
              globeTileEngineUrl={layers.tiles && !night ? (x: number, y: number, z: number) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}` : undefined}
              backgroundImageUrl={night ? `${import.meta.env.BASE_URL}img/night-sky.png` : null}
              backgroundColor={night ? '#05080a' : '#dfe8e5'}
              atmosphereColor={night ? '#7ea2ff' : '#7fb3d5'}
              atmosphereAltitude={0.15}
              onGlobeReady={onReady}
              onGlobeClick={({ lat, lng }) => openLocation({ name: '', lat, lng }, false)}
              pointsData={points}
              pointLat="lat"
              pointLng="lng"
              pointColor="color"
              pointAltitude={0.006}
              pointRadius="r"
              pointLabel="tip"
              onPointClick={(p: object) => { const r = (p as Pt).row; if (r) openLocation({ name: `${r.city.name}, ${r.city.country}`, lat: r.city.lat, lng: r.city.lng }); }}
              ringsData={rings}
              ringLat="lat"
              ringLng="lng"
              ringColor={() => (t: number) => `rgba(147,170,255,${1 - t})`}
              ringMaxRadius={2.5}
              ringPropagationSpeed={reduceMotion() ? 0 : 1.5}
              ringRepeatPeriod={1400}
              labelsData={layers.labels ? majorCities : []}
              labelLat="lat"
              labelLng="lng"
              labelText="name"
              labelSize={(d: object) => (d === hoverLabel ? 1.0 : 0.65)}
              labelDotRadius={0.35}
              labelColor={(d: object) => (d === hoverLabel ? '#ffd166' : night ? '#ffffff' : '#10201c')}
              labelAltitude={0.012}
              labelLabel={(d: object) => `<b>${esc((d as City).name)}</b><br>Tap for the last 30 days`}
              onLabelClick={(d: object) => openCity(d as City)}
              onLabelHover={(d: object | null) => { setHoverLabel(d as City | null); if (wrap.current) wrap.current.style.cursor = d ? 'pointer' : ''; }}
            />
          )}
        </div>
      )}

      {view === 'list' && (
        <div className="absolute inset-0 overflow-y-auto app-scroll bg-canvas pt-36 md:pt-24 pb-28 px-4 md:pl-6 md:pr-[460px]">
          <ListView rows={shownRows} loading={!aqis && !dotsError} error={dotsError} onOpen={r => openLocation({ name: `${r.city.name}, ${r.city.country}`, lat: r.city.lat, lng: r.city.lng })} onCity={openCity} webgl={webgl} />
        </div>
      )}

      {/* Search and view switch */}
      <div className={`absolute z-20 top-3 left-3 right-3 md:right-auto md:w-[440px] space-y-2 ${panel ? (mobile ? 'hidden' : 'md:max-w-[calc(100%-472px)]') : ''}`}>
        <PlaceSearch onPick={p => openLocation(p)} compact />
      </div>
      <div className={`absolute z-20 right-3 ${panel ? "top-16" : "top-16 lg:top-3"} flex gap-2 ${panel && !mobile ? 'md:right-[448px]' : ''} ${panel && mobile ? 'hidden' : ''}`}>
        {webgl && (
          <div className="inline-flex rounded-xl bg-surface border border-line shadow-lift p-1" role="group" aria-label="View">
            <button onClick={() => setView('globe')} aria-pressed={view === 'globe'} className={`btn btn-sm h-8 ${view === 'globe' ? 'bg-sunken' : 'btn-ghost'}`}><GlobeIcon className="w-4 h-4" />Globe</button>
            <button onClick={() => setView('list')} aria-pressed={view === 'list'} className={`btn btn-sm h-8 ${view === 'list' ? 'bg-sunken' : 'btn-ghost'}`}><ListIcon className="w-4 h-4" />List</button>
          </div>
        )}
        <div className="relative">
          <button onClick={() => setLayersOpen(o => !o)} aria-expanded={layersOpen} aria-controls="layers-panel" className="btn btn-secondary btn-sm h-10 shadow-lift"><LayersIcon className="w-4 h-4" />Layers</button>
          {layersOpen && (
            <div id="layers-panel" className="absolute right-0 mt-2 w-72 panel shadow-float p-4 space-y-4 z-30">
              <fieldset className="space-y-2">
                <legend className="label">Show on the map</legend>
                {([['dots', 'Live AQI of 50 cities'], ['labels', 'City names (tap for 30 days)'], ['places', 'Nearby hospitals and parks'], ['tiles', night ? 'Close-up satellite imagery (day imagery only)' : 'Close-up satellite imagery']] as [keyof Layers, string][]).map(([k, label]) => (
                  <label key={k} className="flex items-center gap-2.5 text-[15px] cursor-pointer">
                    <input type="checkbox" className="w-4 h-4 accent-[rgb(var(--brand))]" checked={layers[k]} disabled={k === 'tiles' && night} onChange={e => setLayers(l => ({ ...l, [k]: e.target.checked }))} />{label}
                  </label>
                ))}
              </fieldset>
              <div>
                <label htmlFor="region" className="label">Region</label>
                <select id="region" value={region} onChange={e => setRegion(e.target.value as Region | 'All')} className="field h-10">
                  <option value="All">Whole world</option>
                  {REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <fieldset>
                <legend className="label">Globe imagery</legend>
                <div className="flex gap-1">
                  {(['auto', 'day', 'night'] as const).map(m => <button key={m} onClick={() => saveProfile({ mapTheme: m })} aria-pressed={profile.mapTheme === m} className={`btn btn-sm flex-1 ${profile.mapTheme === m ? 'btn-primary' : 'btn-secondary'}`}>{m === 'auto' ? 'Match theme' : m === 'day' ? 'Day' : 'Night'}</button>)}
                </div>
              </fieldset>
            </div>
          )}
        </div>
      </div>

      {/* Zoom and reset */}
      {view === 'globe' && (
        <div className={`absolute z-20 right-3 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] lg:bottom-16 flex flex-col gap-1.5 ${panel ? 'max-md:hidden md:right-[448px]' : ''}`}>
          <button onClick={() => zoom(0.6)} className="btn btn-secondary btn-icon shadow-lift" aria-label="Zoom in"><PlusIcon /></button>
          <button onClick={() => zoom(1.6)} className="btn btn-secondary btn-icon shadow-lift" aria-label="Zoom out"><MinusIcon /></button>
          <button onClick={() => globeEl.current?.pointOfView({ lat: 20, lng: 78, altitude: mobile ? 2.8 : 2.2 }, reduceMotion() ? 0 : 800)} className="btn btn-secondary btn-icon shadow-lift" aria-label="Reset the view"><ResetIcon /></button>
        </div>
      )}

      {/* Legend and credits */}
      <div className={`absolute z-10 left-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-3 max-w-[calc(100%-5rem)] space-y-1.5 ${panel ? (mobile ? 'hidden' : 'md:max-w-[calc(100%-520px)]') : ''}`}>
        {!online && (
          <div role="status" className="panel shadow-lift p-2.5 text-xs max-w-sm">
            <p><strong className="font-semibold">Offline.</strong> {view === 'globe' ? 'Close-up imagery shows only areas you viewed recently; the rest stays the plain globe.' : 'Showing the last saved city values.'}</p>
            {view === 'globe' && <button onClick={() => setView('list')} className="link mt-1">Use the list instead</button>}
          </div>
        )}
        {layers.dots && (
          <div className="panel shadow-lift p-2.5 space-y-1.5">
            <p className="text-xs font-semibold text-muted px-1">{dotsError ? 'Live city values could not be loaded.' : aqis ? `${dotsOld ? `Saved US AQI from ${timeAgo(dotsOld)} (offline)` : 'Live US AQI'}, ${shownRows.length} of ${rows.length} cities shown.${gaps ? ` ${gaps} more ${gaps === 1 ? 'has' : 'have'} no dot: every pollutant read 0, so the data is probably missing.` : ''} Tap a category to hide it.` : 'Loading live city values...'}</p>
            <AqiLegend hidden={hidden} onToggle={l => setHidden(h => (h.includes(l) ? h.filter(x => x !== l) : [...h, l]))} counts={aqis ? categoryCounts(filterWorld(rows, region, []).map(r => r.aqi)) : undefined} missing={aqis ? gaps : undefined} />
          </div>
        )}
        <p className="text-[11px] text-muted bg-surface/85 rounded-md px-1.5 py-0.5 w-fit">Imagery © Esri, Maxar, Earthstar Geographics; NASA. Air data: Copernicus CAMS via Open-Meteo. Places © OpenStreetMap contributors.</p>
      </div>

      {sheet}
    </div>
  );
};

const ReportSkeleton: React.FC<{ title: string }> = ({ title }) => (
  <div className="p-5 pt-6 space-y-5" aria-busy="true" aria-label="Loading the report">
    <p className="font-display text-2xl font-semibold pr-12">{title || 'Getting live air data'}</p>
    <Skeleton className="h-20 w-40" /><Skeleton className="h-24" /><Skeleton className="h-32" /><Skeleton className="h-40" />
  </div>
);

/** The accessible alternative to the globe: every city with its live AQI, and the ten 30-day snapshots. */
const ListView: React.FC<{ rows: WorldRow[]; loading: boolean; error: boolean; webgl: boolean; onOpen: (r: WorldRow) => void; onCity: (c: City) => void }> = ({ rows, loading, error, webgl, onOpen, onCity }) => (
  <div className="max-w-2xl space-y-8">
    {!webgl && <p className="panel p-4 text-[15px]">This browser cannot draw the 3D globe (WebGL is off or not supported), so places are listed here instead.</p>}
    <section aria-labelledby="lv-now">
      <h2 id="lv-now" className="h-section mb-3">Cities by live AQI, worst first</h2>
      {loading && <div className="space-y-2">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-12" />)}</div>}
      {error && <ErrorState message="The live city values could not be loaded. Search for a place instead." />}
      {!loading && !error && rows.length === 0 && <p className="text-muted">No cities match the region and categories chosen in Layers and the legend.</p>}
      <ul className="divide-y divide-line panel">{rows.map(r => (
        <li key={r.city.name}><button onClick={() => onOpen(r)} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-sunken">
          <span className="flex-1 min-w-0"><span className="block font-semibold truncate">{r.city.name}, {r.city.country}</span><AqiBadge aqi={r.aqi} short className="text-sm text-muted" /></span>
          <span className="font-display text-2xl font-semibold tabular">{r.aqi}</span>
        </button></li>
      ))}</ul>
    </section>
    <section aria-labelledby="lv-30">
      <h2 id="lv-30" className="h-section mb-3">30-day snapshots</h2>
      <div className="flex flex-wrap gap-2">{majorCities.map(c => <button key={c.name} onClick={() => onCity(c)} className="btn btn-secondary btn-sm">{c.name}</button>)}</div>
    </section>
  </div>
);

export default GlobePage;
