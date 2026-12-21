import React, { useEffect, useState } from 'react';
import { deleteMyData, exportMyData, myDataSummary } from '../services/accounts';
import { ACTIVITIES, ALERT_LEVELS, resetProfileCache, SENSITIVITIES, useProfile } from '../services/profile';
import { notifyPermission } from '../services/notify';
import { ErrorText, PageHeader } from '../components/ui';
import { CheckIcon, DownloadIcon, TrashIcon } from '../components/icons';
import { useToast } from '../components/Toast';

/** Everything GeoTrace keeps in this browser: what it is, a download, and "delete everything". There are no accounts. */
const YourDataPage: React.FC = () => {
  const profile = useProfile();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [keepPictures, setKeepPictures] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<Awaited<ReturnType<typeof myDataSummary>> | null>(null);
  useEffect(() => { myDataSummary().then(setSummary).catch(() => setError('What is stored could not be read from this browser.')); }, [profile, done]);

  const download = async () => {
    const blob = new Blob([await exportMyData()], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'geotrace-my-data.json'; a.click(); URL.revokeObjectURL(a.href);
    toast('Downloaded your data.');
  };
  const remove = async () => {
    try {
      await deleteMyData({ keepMapPictures: keepPictures });
      resetProfileCache();
      setConfirm(false); setDone(true); setError('');
    } catch { setError('Some of your data could not be deleted. Close other GeoTrace tabs and try again.'); }
  };

  return (
    <>
      <PageHeader title="Your data" sub="Everything GeoTrace keeps is in this browser, not on a server. There are no accounts and no passwords." />
      <section aria-labelledby="kept-h" className="panel p-6 space-y-3">
        <h2 id="kept-h" className="h-section">What is kept</h2>
        <p className="text-muted max-w-prose">It is not encrypted: anyone who can open this browser's storage tools can read it. Live air requests send only rough coordinates (about 1 km) or the name of the place you look at.</p>
        {summary && (
          <dl className="grid sm:grid-cols-2 gap-x-8 gap-y-2.5 text-[15px] max-w-3xl">
            <Row k="Home place">{profile.homeCity?.name ?? 'Not set'}</Row>
            <Row k="Extra care for">{profile.sensitivities.length ? profile.sensitivities.map(id => SENSITIVITIES.find(s => s.id === id)!.label).join('; ') : 'None chosen'}</Row>
            <Row k="Outdoors">{ACTIVITIES.find(a => a.id === profile.activity)?.label ?? 'Not set'}</Row>
            <Row k="Alert level">{ALERT_LEVELS.find(a => a.aqi === profile.alertAt)?.label} (AQI <span className="font-mono">{profile.alertAt}</span>){summary.placeAlerts ? `; ${summary.placeAlerts} place${summary.placeAlerts > 1 ? 's have their' : ' has its'} own` : ''}</Row>
            <Row k="Notifications">{profile.notify ? `On while the app is open (browser permission: ${notifyPermission()})` : 'Off'}{summary.alertsSent ? `; ${summary.alertsSent} alert${summary.alertsSent > 1 ? 's' : ''} sent in the last two days` : ''}</Row>
            <Row k="Units and look">{profile.distance === 'km' ? 'Kilometres' : 'Miles'}, {profile.clock === '24h' ? '24-hour' : '12-hour'} clock, {profile.theme === 'system' ? 'auto' : profile.theme} theme, {profile.mapTheme === 'auto' ? 'matching' : profile.mapTheme} globe</Row>
            <Row k="Saved places"><span className="font-mono">{summary.saved}</span>{summary.saved ? ` (${summary.customNames} with your own name, ${summary.notes} with a note)` : ''}</Row>
            <Row k="Recent places"><span className="font-mono">{summary.history}</span> (the last 20 you opened)</Row>
            <Row k="Last place looked at">{summary.lastPlace?.name ?? 'None'} (the chat's default place)</Row>
            <Row k="Photo check feedback"><span className="font-mono">{summary.photoFeedback}</span> answer{summary.photoFeedback === 1 ? '' : 's'} (image features, not photos)</Row>
            <Row k="Saved air and map answers"><span className="font-mono">{summary.cache.entries}</span> copies of public data, about <span className="font-mono">{summary.cache.kb}</span> kB, to load faster and work offline</Row>
          </dl>
        )}
      </section>

      <section aria-labelledby="act-h" className="mt-6 panel p-6 space-y-3">
        <h2 id="act-h" className="h-section">Download or delete</h2>
        <p className="hint max-w-prose">Download gives you all of the above as a JSON file. Delete removes all of it from this browser.</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={download} className="btn btn-secondary"><DownloadIcon className="w-4 h-4" />Download my data</button>
          {!confirm && <button onClick={() => { setConfirm(true); setDone(false); }} className="btn btn-secondary text-danger whitespace-normal h-auto min-h-11 py-2"><TrashIcon className="w-4 h-4" />Delete all GeoTrace data in this browser</button>}
        </div>
        {confirm && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-line p-4">
            <p className="font-semibold w-full">Delete your places, settings, photo feedback and saved answers? This cannot be undone.</p>
            <label className="inline-flex items-center gap-2 text-[15px] w-full"><input type="checkbox" className="accent-[rgb(var(--brand))]" checked={!keepPictures} onChange={e => setKeepPictures(!e.target.checked)} />Also remove saved map pictures (they show which areas you looked at)</label>
            <button onClick={remove} className="btn btn-danger">Yes, delete everything</button>
            <button onClick={() => setConfirm(false)} className="btn btn-ghost">Keep it</button>
          </div>
        )}
        {done && <p role="status" className="flex items-center gap-2 text-success font-semibold"><CheckIcon className="w-5 h-5" />Deleted. GeoTrace keeps nothing else in this browser.</p>}
        {error && <ErrorText>{error}</ErrorText>}
      </section>
    </>
  );
};

const Row: React.FC<{ k: string; children: React.ReactNode }> = ({ k, children }) => (
  <div className="border-t border-line pt-2"><dt className="text-sm text-muted">{k}</dt><dd>{children}</dd></div>
);

export default YourDataPage;
