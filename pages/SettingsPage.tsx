import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ALERT_LEVELS, saveProfile, useProfile } from '../services/profile';
import { useSession } from '../services/accounts';
import { exportScanFeedback } from '../services/feedback';
import { clearHttpCache } from '../services/http';
import { askNotifyPermission, notifyPermission } from '../services/notify';
import { PageHeader, Segmented } from '../components/ui';
import { BellIcon, DownloadIcon, TrashIcon } from '../components/icons';
import { useToast } from '../components/Toast';

/** Theme, map imagery, units, alert level and stored data. */
const SettingsPage: React.FC = () => {
  const p = useProfile();
  const session = useSession();
  const toast = useToast();
  const [perm, setPerm] = useState(notifyPermission);
  const clearCache = () => {
    clearHttpCache();
    toast('Cleared saved air data and map look-ups. Your account, places and settings are kept.');
  };
  const toggleNotify = async (on: boolean) => {
    if (!on) return saveProfile({ notify: false });
    const p = await askNotifyPermission();
    setPerm(p);
    if (p === 'granted') { saveProfile({ notify: true }); toast('Notifications are on while GeoTrace is open.'); }
    else toast(p === 'unsupported' ? 'This browser cannot show notifications.' : 'Notifications were not allowed. You can allow them in your browser settings.', 'error');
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
        <section id="alerts" aria-labelledby="alert-h" className="pt-8 border-t border-line">
          <h2 id="alert-h" className="h-section mb-1">Alert level</h2>
          <p className="hint mb-3">A warning shows on your dashboard and in reports when the air now, or in the next 24 hours, reaches this level.</p>
          <fieldset className="space-y-2"><legend className="sr-only">Alert level</legend>
            {ALERT_LEVELS.map(a => (
              <label key={a.aqi} className="flex items-center gap-2.5 cursor-pointer"><input type="radio" name="alertAt" className="w-4 h-4 accent-[rgb(var(--brand))]" checked={p.alertAt === a.aqi} onChange={() => saveProfile({ alertAt: a.aqi })} /><span className="font-semibold">{a.label}</span><span className="text-sm text-muted">{a.hint}</span></label>
            ))}
          </fieldset>
          <p className="hint mt-3">Each saved place can have its own level: choose Edit on the Saved page.</p>
          <div className="mt-5 rounded-card border border-line p-4 space-y-2">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input type="checkbox" className="mt-1 w-4 h-4 accent-[rgb(var(--brand))]" checked={p.notify && perm === 'granted'} disabled={!session || perm === 'unsupported'} onChange={e => toggleNotify(e.target.checked)} />
              <span><span className="font-semibold flex items-center gap-1.5"><BellIcon className="w-4 h-4" />Browser notifications for alerts</span>
                <span className="block text-sm text-muted">Only while GeoTrace is open in a browser tab: there is no server, so nothing can reach you when it is closed. Checked every 30 minutes for your home and saved places, once per alert.</span></span>
            </label>
            {perm === 'denied' && <p className="text-sm text-danger">Notifications are blocked for this site. Allow them in your browser's site settings, then turn this on.</p>}
            {perm === 'unsupported' && <p className="text-sm text-muted">This browser cannot show notifications. Alerts still show on your dashboard.</p>}
            {!session && <p className="text-sm text-muted">Sign in or continue as a guest to turn this on.</p>}
          </div>
        </section>
        <section aria-labelledby="stored-h" className="pt-8 border-t border-line space-y-3">
          <h2 id="stored-h" className="h-section">Stored on this device</h2>
          <p className="text-muted">Live air answers are reused for 15 minutes (30-day history for an hour), place names for a month and nearby places for a week, so repeat visits are fast and the free services are asked less often. When you are offline, the last saved numbers are shown with how old they are.</p>
          <div className="flex flex-wrap gap-2">
            <button onClick={clearCache} className="btn btn-secondary"><TrashIcon className="w-4 h-4" />Clear saved air data</button>
            <button onClick={download} className="btn btn-secondary"><DownloadIcon className="w-4 h-4" />Download photo feedback</button>
            {session && <Link to="/setup" className="btn btn-ghost">Run the setup again</Link>}
          </div>
        </section>
      </div>
    </>
  );
};

export default SettingsPage;
