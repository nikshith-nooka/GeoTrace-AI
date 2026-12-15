import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { accountDetails, deleteMyData, exportMyData, myDataSummary, signOut, useSession } from '../services/accounts';
import { ACTIVITIES, ALERT_LEVELS, saveProfile, SENSITIVITIES, useProfile, type Activity, type Sensitivity } from '../services/profile';
import { notifyPermission } from '../services/notify';
import { PlaceSearch } from '../components/PlaceSearch';
import { PageHeader } from '../components/ui';
import { DownloadIcon, LogOutIcon, PinIcon, TrashIcon } from '../components/icons';
import { useToast } from '../components/Toast';

/** Who you are on this device, your home place and sensitive groups, and your data. */
const ProfilePage: React.FC = () => {
  const session = useSession();
  const profile = useProfile();
  const navigate = useNavigate();
  const toast = useToast();
  const [details, setDetails] = useState<{ email: string; name: string; createdAt: string } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [keepPictures, setKeepPictures] = useState(false);
  const [summary, setSummary] = useState<Awaited<ReturnType<typeof myDataSummary>> | null>(null);
  useEffect(() => { accountDetails().then(setDetails); }, [session]);
  useEffect(() => { if (session) myDataSummary().then(setSummary).catch(() => setSummary(null)); }, [session, profile]);

  const toggle = (id: Sensitivity) => saveProfile({ sensitivities: profile.sensitivities.includes(id) ? profile.sensitivities.filter(s => s !== id) : [...profile.sensitivities, id] });
  const download = async () => {
    const blob = new Blob([await exportMyData()], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'geotrace-my-data.json'; a.click(); URL.revokeObjectURL(a.href);
    toast('Downloaded your data.');
  };
  const guest = session?.kind === 'guest';

  return (
    <>
      <PageHeader title={guest ? 'Guest' : details?.name ?? 'Profile'} sub={guest ? 'You are using GeoTrace as a guest. Create an account to keep separate places and settings for each person on this device.' : details ? `${details.email}. Account created ${new Date(details.createdAt).toLocaleDateString()}. Stored in this browser only.` : undefined}
        actions={<button onClick={() => { signOut(); navigate('/'); }} className="btn btn-secondary"><LogOutIcon className="w-4 h-4" />Sign out</button>} />
      {guest && <Link to="/signup" className="btn btn-primary mb-8">Create an account</Link>}

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <section aria-labelledby="home-h" className="panel p-6 space-y-3">
          <h2 id="home-h" className="h-section">Home place</h2>
          <p className="flex items-center gap-2">{profile.homeCity ? <><PinIcon className="w-5 h-5 text-brand" /><strong>{profile.homeCity.name}</strong></> : <span className="text-muted">Not set. Your dashboard asks for one.</span>}</p>
          <PlaceSearch onPick={p => { saveProfile({ homeCity: p }); toast(`${p.name} is now your home place.`); }} placeholder="Change home place" compact />
        </section>
        <section aria-labelledby="sens-h" className="panel p-6">
          <h2 id="sens-h" className="h-section mb-1">Extra care for</h2>
          <p className="hint mb-3">Changes the guidance on your dashboard and in reports. General guidance, never a diagnosis.</p>
          <fieldset className="space-y-2"><legend className="sr-only">Sensitive groups</legend>
            {SENSITIVITIES.map(s => (
              <label key={s.id} className="flex items-start gap-2.5 cursor-pointer">
                <input type="checkbox" className="mt-1 w-4 h-4 accent-[rgb(var(--brand))]" checked={profile.sensitivities.includes(s.id)} onChange={() => toggle(s.id)} />
                <span><span className="block font-semibold">{s.label}</span><span className="block text-sm text-muted leading-snug">{s.hint}</span></span>
              </label>
            ))}
          </fieldset>
        </section>
        <section aria-labelledby="act-h" className="panel p-6 lg:col-span-2">
          <h2 id="act-h" className="h-section mb-1">What do you do outdoors?</h2>
          <p className="hint mb-3">Optional. Your dashboard briefing then finds the cleanest window for it in today's forecast.</p>
          <fieldset className="flex flex-wrap gap-2"><legend className="sr-only">Outdoor activity</legend>
            {[{ id: null, label: 'Nothing in particular' }, ...ACTIVITIES].map(a => (
              <label key={a.id ?? 'none'} className={`inline-flex items-center gap-2 h-10 px-3.5 rounded-xl border cursor-pointer text-[15px] ${profile.activity === a.id ? 'border-brand bg-brand/5 font-semibold' : 'border-line hover:bg-sunken'}`}>
                <input type="radio" name="activity" className="accent-[rgb(var(--brand))]" checked={profile.activity === a.id} onChange={() => saveProfile({ activity: a.id as Activity | null })} />{a.label}
              </label>
            ))}
          </fieldset>
        </section>
      </div>

      <section aria-labelledby="data-h" className="mt-6 panel p-6 space-y-3">
        <h2 id="data-h" className="h-section">Your data</h2>
        <p className="text-muted max-w-prose">Everything GeoTrace keeps is in this browser, not on a server, and it is not encrypted: anyone who can open this browser's storage tools can read it. Live air requests send only the rough coordinates (about 1 km) or the name of the place you look at; map services also see this site's address, never yours.</p>
        {summary && (
          <dl className="grid sm:grid-cols-2 gap-x-8 gap-y-2.5 text-[15px] max-w-3xl">
            <Row k="Account">{summary.account ? `${summary.account.name}, ${summary.account.email} (password stored only as a salted hash)` : 'Guest on this device'}</Row>
            <Row k="Home place">{profile.homeCity?.name ?? 'Not set'}</Row>
            <Row k="Extra care for">{profile.sensitivities.length ? profile.sensitivities.map(id => SENSITIVITIES.find(s => s.id === id)!.label).join('; ') : 'None chosen'}</Row>
            <Row k="Outdoors">{ACTIVITIES.find(a => a.id === profile.activity)?.label ?? 'Not set'}</Row>
            <Row k="Alert level">{ALERT_LEVELS.find(a => a.aqi === profile.alertAt)?.label} (AQI {profile.alertAt}){summary.placeAlerts ? `; ${summary.placeAlerts} place${summary.placeAlerts > 1 ? 's have their' : ' has its'} own` : ''}</Row>
            <Row k="Notifications">{profile.notify ? `On while the app is open (browser permission: ${notifyPermission()})` : 'Off'}{summary.alertsSent ? `; ${summary.alertsSent} alert${summary.alertsSent > 1 ? 's' : ''} sent in the last two days` : ''}</Row>
            <Row k="Units and look">{profile.distance === 'km' ? 'Kilometres' : 'Miles'}, {profile.clock === '24h' ? '24-hour' : '12-hour'} clock, {profile.theme === 'system' ? 'system' : profile.theme} theme, {profile.mapTheme === 'auto' ? 'matching' : profile.mapTheme} globe</Row>
            <Row k="Saved places">{summary.saved}{summary.saved ? ` (${summary.customNames} with your own name, ${summary.notes} with a note)` : ''}</Row>
            <Row k="Recent places">{summary.history} (the last 20 you opened)</Row>
            <Row k="Last place looked at">{summary.lastPlace?.name ?? 'None'} (the chat's default place)</Row>
            <Row k="Photo check feedback">{summary.photoFeedback} answer{summary.photoFeedback === 1 ? '' : 's'}, kept for this device (image features, not photos)</Row>
            <Row k="Saved air and map answers">{summary.cache.entries} copies of public data, about {summary.cache.kb} kB, to load faster and work offline</Row>
          </dl>
        )}
        <p className="hint max-w-prose">Download gives you all of this as a file. {guest ? 'Clearing' : 'Deleting'} removes all of it from this browser, including this device's photo feedback and saved answers.</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={download} className="btn btn-secondary"><DownloadIcon className="w-4 h-4" />Download my data</button>
          {!confirm ? <button onClick={() => setConfirm(true)} className="btn btn-secondary text-danger"><TrashIcon className="w-4 h-4" />{guest ? 'Clear guest data' : 'Delete my account'}</button> : (
            <span className="flex flex-wrap items-center gap-2" role="alert">
              <span className="font-semibold">{guest ? 'Clear guest places, settings and everything listed above?' : 'Delete your account and everything listed above?'} This cannot be undone.</span>
              <label className="inline-flex items-center gap-2 text-[15px]"><input type="checkbox" className="accent-[rgb(var(--brand))]" checked={!keepPictures} onChange={e => setKeepPictures(!e.target.checked)} />Also remove saved map pictures (they show which areas you looked at)</label>
              <button onClick={async () => { await deleteMyData({ keepMapPictures: keepPictures }); navigate('/'); }} className="btn btn-primary bg-danger">Yes, delete</button>
              <button onClick={() => setConfirm(false)} className="btn btn-ghost">Keep it</button>
            </span>
          )}
        </div>
      </section>
    </>
  );
};

const Row: React.FC<{ k: string; children: React.ReactNode }> = ({ k, children }) => (
  <div className="border-t border-line pt-2"><dt className="text-sm text-muted">{k}</dt><dd>{children}</dd></div>
);

export default ProfilePage;
