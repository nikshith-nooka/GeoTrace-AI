import React from 'react';
import { Link } from 'react-router-dom';
import { ALERT_LEVELS, saveProfile, useProfile } from '../services/profile';
import { useSession } from '../services/accounts';
import { exportScanFeedback } from '../services/feedback';
import { PageHeader, Segmented } from '../components/ui';
import { DownloadIcon, TrashIcon } from '../components/icons';
import { useToast } from '../components/Toast';

/** Theme, map imagery, units, alert level and stored data. */
const SettingsPage: React.FC = () => {
  const p = useProfile();
  const session = useSession();
  const toast = useToast();
  const clearCache = () => {
    for (const k of Object.keys(localStorage)) if (/^geotrace_(reports_v3|places_|place_|search_|city_dots)/.test(k)) localStorage.removeItem(k);
    toast('Cleared saved reports and map look-ups. Your account, places and settings are kept.');
  };
  const download = async () => {
    const blob = new Blob([await exportScanFeedback()], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'geotrace-photo-feedback.json'; a.click(); URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <PageHeader title="Settings" sub={session ? 'Saved for you in this browser.' : <>You are not signed in, so changes last until you close this tab. <Link className="link" to="/signin?next=/settings">Sign in</Link> to keep them.</>} />
      <div className="max-w-2xl space-y-8">
        <section aria-labelledby="look-h" className="space-y-5">
          <h2 id="look-h" className="h-section">Look</h2>
          <Segmented name="theme" label="Theme" value={p.theme} onChange={v => saveProfile({ theme: v })} options={[{ value: 'system', label: 'Match system' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
          <Segmented name="map" label="Globe imagery" value={p.mapTheme} onChange={v => saveProfile({ mapTheme: v })} options={[{ value: 'auto', label: 'Match theme' }, { value: 'day', label: 'Day' }, { value: 'night', label: 'Night lights' }]} />
        </section>
        <section aria-labelledby="units-h" className="space-y-5 pt-8 border-t border-line">
          <h2 id="units-h" className="h-section">Units</h2>
          <Segmented name="distance" label="Distance" value={p.distance} onChange={v => saveProfile({ distance: v })} options={[{ value: 'km', label: 'Kilometres' }, { value: 'mi', label: 'Miles' }]} />
          <Segmented name="clock" label="Clock" value={p.clock} onChange={v => saveProfile({ clock: v })} options={[{ value: '24h', label: '24-hour' }, { value: '12h', label: '12-hour' }]} />
        </section>
        <section aria-labelledby="alert-h" className="pt-8 border-t border-line">
          <h2 id="alert-h" className="h-section mb-1">Alert level</h2>
          <p className="hint mb-3">A warning shows on your dashboard and in reports when the air now, or in the next 24 hours, reaches this level.</p>
          <fieldset className="space-y-2"><legend className="sr-only">Alert level</legend>
            {ALERT_LEVELS.map(a => (
              <label key={a.aqi} className="flex items-center gap-2.5 cursor-pointer"><input type="radio" name="alertAt" className="w-4 h-4 accent-[rgb(var(--brand))]" checked={p.alertAt === a.aqi} onChange={() => saveProfile({ alertAt: a.aqi })} /><span className="font-semibold">{a.label}</span><span className="text-sm text-muted">{a.hint}</span></label>
            ))}
          </fieldset>
        </section>
        <section aria-labelledby="stored-h" className="pt-8 border-t border-line space-y-3">
          <h2 id="stored-h" className="h-section">Stored on this device</h2>
          <p className="text-muted">Reports are kept for an hour and nearby places for a week, so repeat visits are fast and the free services are asked less often.</p>
          <div className="flex flex-wrap gap-2">
            <button onClick={clearCache} className="btn btn-secondary"><TrashIcon className="w-4 h-4" />Clear saved reports</button>
            <button onClick={download} className="btn btn-secondary"><DownloadIcon className="w-4 h-4" />Download photo feedback</button>
            {session && <Link to="/setup" className="btn btn-ghost">Run the setup again</Link>}
          </div>
        </section>
      </div>
    </>
  );
};

export default SettingsPage;
