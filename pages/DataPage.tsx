import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchAir, type AirData } from '../services/airData';
import { categoryCounts, dailySeries, hourProfile, pollutantSummary } from '../services/explore';
import { NetworkError } from '../services/geoService';
import { category } from '../services/aqi';
import { useProfile } from '../services/profile';
import type { Place } from '../types';
import { PlaceSearch } from '../components/PlaceSearch';
import { CategoryBars, DailyTrend, GuidelineBars, HourProfileChart } from '../components/charts';
import { EmptyState, ErrorState, PageHeader, Skeleton } from '../components/ui';
import { ChartIcon, CloseIcon } from '../components/icons';

type Loaded = { place: Place; air: AirData } | { place: Place; error: string } | { place: Place };

const load = (p: Place, set: (l: Loaded) => void) => {
  set({ place: p });
  fetchAir(p.lat, p.lng, 30).then(air => set({ place: p, air })).catch(e => set({ place: p, error: e instanceof NetworkError ? e.message : 'The history for this place could not be loaded.' }));
};

/** 30 days of hourly model data for one place (and optionally a second to compare), as charts and tables. */
const DataPage: React.FC = () => {
  const profile = useProfile();
  const [params, setParams] = useSearchParams();
  const fromUrl = (): Place | null => {
    const lat = Number(params.get('lat')), lng = Number(params.get('lng'));
    return params.has('lat') && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { name: params.get('name') || `${lat.toFixed(2)}, ${lng.toFixed(2)}`, lat, lng } : null;
  };
  const [main, setMain] = useState<Loaded | null>(null);
  const [other, setOther] = useState<Loaded | null>(null);

  useEffect(() => {
    const p = fromUrl() ?? profile.homeCity;
    if (p && (!main || main.place.lat !== p.lat || main.place.lng !== p.lng)) load(p, setMain);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, profile.homeCity]);

  const choose = (p: Place) => setParams({ lat: p.lat.toFixed(4), lng: p.lng.toFixed(4), name: p.name });

  const days = main && 'air' in main ? dailySeries(main.air) : [];
  const otherDays = other && 'air' in other ? dailySeries(other.air) : [];
  const avg = days.length ? Math.round(days.reduce((a, d) => a + d.aqi, 0) / days.length) : 0;
  const worst = days.reduce<{ date: string; aqi: number } | null>((w, d) => (!w || d.aqi > w.aqi ? d : w), null);
  const fmt = (d: string) => new Date(`${d}T12:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

  return (
    <>
      <PageHeader title="Data" sub="The last 30 days of hourly air quality for a place, from the Copernicus atmosphere model." />
      <div className="max-w-2xl"><PlaceSearch onPick={choose} placeholder="Choose a place to explore" /></div>

      {!main && <div className="mt-8"><EmptyState icon={<ChartIcon className="w-6 h-6" />} title="Choose a place" body="Search above, or set a home place in Settings to see it here first." /></div>}
      {main && 'error' in main && <div className="mt-8"><ErrorState message={main.error} onRetry={() => load(main.place, setMain)} /></div>}
      {main && !('air' in main) && !('error' in main) && <div className="mt-8 grid lg:grid-cols-2 gap-6" aria-label="Loading history"><Skeleton className="h-72" /><Skeleton className="h-72" /><Skeleton className="h-60" /><Skeleton className="h-60" /></div>}

      {main && 'air' in main && (
        <div className="mt-8 space-y-6">
          <section className="panel p-5 sm:p-6" aria-labelledby="sum-h">
            <h2 id="sum-h" className="font-display text-2xl font-semibold">{main.place.name}</h2>
            {days.length === 0 ? <p className="mt-2 text-muted">The model returned too few hours for this place to make daily averages.</p> : (
              <dl className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4 tabular">
                <div><dt className="text-sm text-muted">Days with data</dt><dd className="font-display text-2xl font-semibold">{days.length}</dd></div>
                <div><dt className="text-sm text-muted">Average daily AQI</dt><dd className="font-display text-2xl font-semibold">{avg} <span className="text-base font-normal text-muted">{category(avg)}</span></dd></div>
                <div><dt className="text-sm text-muted">Good days (50 or below)</dt><dd className="font-display text-2xl font-semibold">{days.filter(d => d.aqi <= 50).length}</dd></div>
                <div><dt className="text-sm text-muted">Worst day</dt><dd className="font-display text-2xl font-semibold">{worst?.aqi} <span className="text-base font-normal text-muted">{worst && fmt(worst.date)}</span></dd></div>
              </dl>
            )}
          </section>

          <section className="panel p-5 sm:p-6" aria-labelledby="trend-h">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
              <h2 id="trend-h" className="h-section">Daily average AQI</h2>
              {other ? (
                <button onClick={() => setOther(null)} className="btn btn-secondary btn-sm"><CloseIcon className="w-4 h-4" />Stop comparing with {other.place.name.split(',')[0]}</button>
              ) : <details className="w-full sm:w-80"><summary className="btn btn-secondary btn-sm cursor-pointer">Compare with another place</summary><div className="mt-2"><PlaceSearch onPick={p => load(p, setOther)} locate={false} compact /></div></details>}
            </div>
            {other && 'error' in other && <div className="mb-3"><ErrorState message={other.error} onRetry={() => load(other.place, setOther)} /></div>}
            {other && !('air' in other) && !('error' in other) && <p className="mb-3 text-muted">Loading {other.place.name}...</p>}
            <DailyTrend series={[{ name: main.place.name.split(',')[0], days }, ...(otherDays.length ? [{ name: other!.place.name.split(',')[0], days: otherDays }] : [])]} />
          </section>

          <div className="grid lg:grid-cols-2 gap-6">
            <section className="panel p-5 sm:p-6" aria-labelledby="dist-h">
              <h2 id="dist-h" className="h-section mb-3">Days in each category</h2>
              <CategoryBars counts={categoryCounts(days.map(d => d.aqi))} unit="days" caption="Days per AQI category" />
            </section>
            <section className="panel p-5 sm:p-6" aria-labelledby="hour-h">
              <h2 id="hour-h" className="h-section mb-1">The usual day</h2>
              <p className="hint mb-3">Average fine particles (PM2.5, µg/m³) for each hour of the day, local time. The AQI itself is a rolling average, so it barely changes by hour; PM2.5 shows when the air is usually worst.</p>
              <HourProfileChart hours={hourProfile(main.air)} clock={profile.clock} />
            </section>
          </div>

          <section className="panel p-5 sm:p-6" aria-labelledby="who-h">
            <h2 id="who-h" className="h-section mb-1">Against the WHO guidelines</h2>
            <p className="hint mb-3">30-day average for PM2.5 and NO₂ against the 24-hour guideline; the highest hour for ozone against the 8-hour guideline.</p>
            <GuidelineBars rows={pollutantSummary(main.air)} />
          </section>
          <p className="text-sm text-muted">Model data (Copernicus CAMS, about 10 to 40 km grid) via Open-Meteo, CC BY 4.0. Days with fewer than 12 hourly values are left out.</p>
        </div>
      )}
    </>
  );
};

export default DataPage;
