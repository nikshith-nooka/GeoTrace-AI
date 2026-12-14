import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { currentAqiMany, fetchAir, type AirData } from '../services/airData';
import { forecastSeries, hazardsFor, modelGap, next24 } from '../services/airReport';
import { currentPollutants } from '../services/explore';
import { NetworkError } from '../services/geoService';
import { alertFor, formatHour, localiseTimes, saveProfile, useProfile } from '../services/profile';
import { listPlaces, useSession, type SavedPlace } from '../services/accounts';
import { AlertBanner, Advice, AqiBadge, EmptyState, ErrorState, HourBars, PageHeader, Skeleton, Source, tint } from '../components/ui';
import { PlaceSearch } from '../components/PlaceSearch';
import { BookmarkIcon, CameraIcon, ChatIcon, GlobeIcon, PinIcon } from '../components/icons';

const mapLink = (p: { lat: number; lng: number; name: string }) => `/map?lat=${p.lat.toFixed(4)}&lng=${p.lng.toFixed(4)}&name=${encodeURIComponent(p.name)}`;

const DashboardPage: React.FC = () => {
  const profile = useProfile();
  const session = useSession();
  const home = profile.homeCity;
  const [air, setAir] = useState<AirData | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<(SavedPlace & { aqi: number | null })[] | null>(null);

  const load = useCallback(() => {
    if (!home) return;
    setAir(null); setError('');
    fetchAir(home.lat, home.lng).then(setAir).catch(e => setError(e instanceof NetworkError ? e.message : 'Live air data is not available right now.'));
  }, [home]);
  useEffect(load, [load]);

  useEffect(() => {
    let live = true;
    listPlaces('saved').then(async list => {
      if (!list.length) return live && setSaved([]);
      const aqis = await currentAqiMany(list).catch(() => list.map(() => null));
      if (live) setSaved(list.map((p, i) => ({ ...p, aqi: aqis[i] == null ? null : Math.round(aqis[i]!) })));
    });
    return () => { live = false; };
  }, [session]);

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const who = session?.kind === 'account' ? `, ${session.name.split(' ')[0]}` : '';

  const aqi = air ? Math.round(air.current.us_aqi!) : 0;
  const hours = air ? forecastSeries(air, 23, 1) : [];
  const { best, worst } = air ? next24(air) : { best: null, worst: null };

  return (
    <>
      <PageHeader title={`${greet}${who}`} sub={home ? <>The air in {home.name}, and what it means for you.</> : 'Choose a home place to see its air here every time you open GeoTrace.'} />

      {!home && (
        <EmptyState icon={<PinIcon className="w-6 h-6" />} title="No home place yet" body="Search for your city or use your location. You can change it any time in Settings."
          action={<div className="w-full max-w-lg"><PlaceSearch onPick={p => saveProfile({ homeCity: p })} /></div>} />
      )}

      {home && error && <ErrorState message={error} onRetry={load} />}

      {home && !error && !air && (
        <div className="space-y-4" aria-label="Loading the air for your home place"><Skeleton className="h-56" /><Skeleton className="h-40" /></div>
      )}

      {home && air && (
        <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
          <section aria-labelledby="now-h" className="rounded-card overflow-hidden border border-ink/10">
            <div className="p-6 sm:p-8 space-y-5" style={{ background: tint(aqi) }}>
              <h2 id="now-h" className="font-semibold text-ink/80 flex items-center gap-2"><PinIcon className="w-4 h-4" />{home.name}</h2>
              <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
                <p className="font-display text-[6rem] sm:text-[7.5rem] leading-[0.8] font-semibold tabular" aria-label={`US AQI ${aqi}`}>{aqi}</p>
                <div className="pb-2"><p className="text-sm text-ink/75">US AQI now</p><AqiBadge aqi={aqi} className="text-xl font-semibold" /></div>
              </div>
              <Advice aqi={aqi} profile={profile} />
            </div>
            <div className="bg-surface p-6 sm:p-8 space-y-4">
              <AlertBanner alert={alertFor(aqi, hours, profile.alertAt)} profile={profile} />
              <h3 className="h-section">Next 24 hours</h3>
              <HourBars hours={hours} clock={profile.clock} label={`Hourly AQI forecast for ${home.name}`} />
              {best && worst && best.time && (
                <p className="text-[15px]">Cleanest around <strong>{formatHour(best.time, profile.clock)}</strong> (AQI {best.aqi}); worst around <strong>{formatHour(worst.time, profile.clock)}</strong> (AQI {worst.aqi}).</p>
              )}
              <Source updated={air.current.time} clock={profile.clock} gap={modelGap(air.current)} />
            </div>
          </section>

          <div className="space-y-6">
            <section aria-labelledby="poll-h" className="panel p-6">
              <h2 id="poll-h" className="h-section mb-1">Pollutants now</h2>
              <table className="data-table w-full text-[15px] tabular">
                <thead><tr><th>Pollutant</th><th>Level</th><th>vs WHO</th></tr></thead>
                <tbody>{currentPollutants(air).map(p => (
                  <tr key={p.name}><td className="font-semibold">{p.name}</td><td>{p.value} <span className="text-muted text-sm">{p.unit}</span></td>
                    <td className={p.ratio > 1 ? 'text-danger font-semibold' : 'text-muted'}>{p.ratio > 1 ? `${p.ratio.toFixed(1)}× guideline` : 'below guideline'}</td></tr>
                ))}</tbody>
              </table>
              <p className="hint mt-3">WHO 2021 guidelines: 24-hour levels, 8-hour for ozone.</p>
            </section>
            <section aria-labelledby="watch-h" className="panel p-6">
              <h2 id="watch-h" className="h-section mb-2">Things to watch</h2>
              {hazardsFor(air).length ? <ul className="space-y-2.5">{hazardsFor(air).map(h => <li key={h.title}><p className="font-semibold">{h.title}</p><p className="text-[15px] text-muted">{localiseTimes(h.description, profile.clock)}</p></li>)}</ul>
                : <p className="text-muted">Nothing is above the WHO guideline levels right now.</p>}
            </section>
          </div>
        </div>
      )}

      <section aria-labelledby="saved-h" className="mt-10">
        <div className="flex items-center justify-between mb-3"><h2 id="saved-h" className="h-section">Saved places</h2>{!!saved?.length && <Link to="/saved" className="link text-[15px]">Manage</Link>}</div>
        {saved === null && <Skeleton className="h-16" />}
        {saved?.length === 0 && <EmptyState icon={<BookmarkIcon className="w-6 h-6" />} title="Nothing saved yet" body="Open a place on the map or in Search and choose Save place. Its live AQI then shows here." action={<Link to="/map" className="btn btn-secondary btn-sm"><GlobeIcon className="w-4 h-4" />Open the map</Link>} />}
        {!!saved?.length && (
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{saved.slice(0, 6).map(p => (
            <li key={p.id}><Link to={mapLink(p)} className="panel flex items-center justify-between gap-3 p-4 hover:bg-sunken transition-colors">
              <span className="min-w-0"><span className="block font-semibold truncate">{p.name}</span>{p.aqi != null ? <AqiBadge aqi={p.aqi} short className="text-sm text-muted" /> : <span className="text-sm text-muted">No live value right now</span>}</span>
              {p.aqi != null && <span className="font-display text-3xl font-semibold tabular">{p.aqi}</span>}
            </Link></li>
          ))}</ul>
        )}
      </section>

      <section aria-label="Other tools" className="mt-10 grid sm:grid-cols-3 gap-3">
        {[{ to: '/map', icon: GlobeIcon, t: 'Explore the map', d: 'Tap anywhere on Earth for its air.' }, { to: '/photo', icon: CameraIcon, t: 'Check a photo', d: 'See how hazy the sky looks, on your device.' }, { to: '/ask', icon: ChatIcon, t: 'Ask a question', d: 'Is it safe to run? What is PM2.5?' }].map(x => (
          <Link key={x.to} to={x.to} className="flex gap-3 p-4 rounded-card hover:bg-sunken transition-colors"><x.icon className="w-6 h-6 text-brand shrink-0" /><span><span className="block font-semibold">{x.t}</span><span className="text-[15px] text-muted">{x.d}</span></span></Link>
        ))}
      </section>
    </>
  );
};

export default DashboardPage;
