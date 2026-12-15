import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchAir, type AirData, type Freshness } from '../services/airData';
import { forecastSeries, hazardsFor, modelGap, next24 } from '../services/airReport';
import { currentPollutants, timesGuideline } from '../services/explore';
import { NetworkError } from '../services/geoService';
import { alertFor, formatHour, localiseTimes, saveProfile, useProfile } from '../services/profile';
import { useSession } from '../services/accounts';
import { AlertBanner, Advice, AqiBadge, EmptyState, ErrorState, HazardTitle, HourBars, MISSING_TINT, MissingReading, PageHeader, PollutantLink, Skeleton, Source, StaleNote, tint } from '../components/ui';
import { Briefing } from '../components/Briefing';
import { PlaceSearch } from '../components/PlaceSearch';
import { CameraIcon, ChatIcon, GlobeIcon, PinIcon } from '../components/icons';

const DashboardPage: React.FC = () => {
  const profile = useProfile();
  const session = useSession();
  const home = profile.homeCity;
  const [air, setAir] = useState<(AirData & Freshness) | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    if (!home) return;
    setAir(null); setError('');
    fetchAir(home.lat, home.lng).then(setAir).catch(e => setError(e instanceof NetworkError ? e.message : 'Live air data is not available right now.'));
  }, [home]);
  useEffect(load, [load]);

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const who = session?.kind === 'account' ? `, ${session.name.split(' ')[0]}` : '';

  const aqi = air ? Math.round(air.current.us_aqi!) : 0;
  const gap = air ? modelGap(air.current) : false; // every pollutant 0: no AQI is shown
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
            <div className="p-6 sm:p-8 space-y-5" style={{ background: gap ? MISSING_TINT : tint(aqi) }}>
              <h2 id="now-h" className="font-semibold text-ink/80 flex items-center gap-2"><PinIcon className="w-4 h-4" />{home.name}</h2>
              {gap ? <MissingReading /> : <>
              <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
                <p className="font-display text-[6rem] sm:text-[7.5rem] leading-[0.8] font-semibold tabular" aria-label={`US AQI ${aqi}`}>{aqi}</p>
                <div className="pb-2"><p className="text-sm text-ink/75">US AQI now</p><AqiBadge aqi={aqi} className="text-xl font-semibold" /></div>
              </div>
              <Advice aqi={aqi} profile={profile} />
              </>}
            </div>
            <div className="bg-surface p-6 sm:p-8 space-y-4">
              <StaleNote at={air.fetchedAt} stale={air.stale} onRetry={load} />
              {!gap && <AlertBanner alert={alertFor(aqi, hours, profile.alertAt)} profile={profile} />}
              <h3 className="h-section">Next 24 hours</h3>
              {gap ? <p className="text-muted">No forecast is shown while the model's data looks missing.</p> : <HourBars hours={hours} clock={profile.clock} label={`Hourly AQI forecast for ${home.name}`} />}
              {!gap && best && worst && best.time && (
                <p className="text-[15px]">Cleanest around <strong>{formatHour(best.time, profile.clock)}</strong> (AQI {best.aqi}); worst around <strong>{formatHour(worst.time, profile.clock)}</strong> (AQI {worst.aqi}).</p>
              )}
              <Source updated={air.current.time} clock={profile.clock} />
            </div>
          </section>

          <div className="space-y-6">
            <section aria-labelledby="poll-h" className="panel p-6">
              <h2 id="poll-h" className="h-section mb-1">Pollutants now</h2>
              <table className="data-table w-full text-[15px] tabular">
                <thead><tr><th>Pollutant</th><th>Level</th><th>vs WHO</th></tr></thead>
                <tbody>{currentPollutants(air).map(p => (
                  <tr key={p.name}><td className="font-semibold"><PollutantLink name={p.name} /></td>
                    {p.value == null ? <><td className="text-muted">No data</td><td className="text-muted">–</td></> : <>
                    <td>{p.value} <span className="text-muted text-sm">{p.unit}</span></td>
                    <td className={p.value > p.guideline ? 'text-danger font-semibold' : 'text-muted'}>{p.value > p.guideline ? `${timesGuideline(p.value / p.guideline)} guideline` : 'below guideline'}</td></>}</tr>
                ))}</tbody>
              </table>
              <p className="hint mt-3">{gap ? 'No values are shown while the data is probably missing.' : 'WHO 2021 guidelines: 24-hour levels, 8-hour for ozone.'}</p>
            </section>
            <section aria-labelledby="watch-h" className="panel p-6">
              <h2 id="watch-h" className="h-section mb-2">Things to watch</h2>
              {gap ? <p className="text-muted">Not checked while the data is probably missing.</p> : hazardsFor(air).length ? <ul className="space-y-2.5">{hazardsFor(air).map(h => <li key={h.title}><HazardTitle title={h.title} /><p className="text-[15px] text-muted">{localiseTimes(h.description, profile.clock)}</p></li>)}</ul>
                : <p className="text-muted">Nothing is above the WHO guideline levels right now.</p>}
            </section>
          </div>
        </div>
      )}

      <Briefing />

      <section aria-label="Other tools" className="mt-10 grid sm:grid-cols-3 gap-3">
        {[{ to: '/map', icon: GlobeIcon, t: 'Explore the map', d: 'Tap anywhere on Earth for its air.' }, { to: '/photo', icon: CameraIcon, t: 'Check a photo', d: 'See how hazy the sky looks, on your device.' }, { to: '/ask', icon: ChatIcon, t: 'Ask a question', d: 'Is it safe to run? What is PM2.5?' }].map(x => (
          <Link key={x.to} to={x.to} className="flex gap-3 p-4 rounded-card hover:bg-sunken transition-colors"><x.icon className="w-6 h-6 text-brand shrink-0" /><span><span className="block font-semibold">{x.t}</span><span className="text-[15px] text-muted">{x.d}</span></span></Link>
        ))}
      </section>
    </>
  );
};

export default DashboardPage;
