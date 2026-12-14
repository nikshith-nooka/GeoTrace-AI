import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { accountDetails, deleteMyData, exportMyData, signOut, useSession } from '../services/accounts';
import { saveProfile, SENSITIVITIES, useProfile, type Sensitivity } from '../services/profile';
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
  useEffect(() => { accountDetails().then(setDetails); }, [session]);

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
      </div>

      <section aria-labelledby="data-h" className="mt-6 panel p-6 space-y-3">
        <h2 id="data-h" className="h-section">Your data</h2>
        <p className="text-muted max-w-prose">Everything GeoTrace keeps about you is in this browser: {guest ? 'guest' : 'account'} details, settings, saved places and recent places. Nothing is sent to a server. Live air requests send only the coordinates of the place you look at.</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={download} className="btn btn-secondary"><DownloadIcon className="w-4 h-4" />Download my data</button>
          {!confirm ? <button onClick={() => setConfirm(true)} className="btn btn-secondary text-danger"><TrashIcon className="w-4 h-4" />{guest ? 'Clear guest data' : 'Delete my account'}</button> : (
            <span className="flex flex-wrap items-center gap-2" role="alert">
              <span className="font-semibold">{guest ? 'Clear guest places and settings?' : 'Delete your account, places and settings?'} This cannot be undone.</span>
              <button onClick={async () => { await deleteMyData(); navigate('/'); }} className="btn btn-primary bg-danger">Yes, delete</button>
              <button onClick={() => setConfirm(false)} className="btn btn-ghost">Keep it</button>
            </span>
          )}
        </div>
      </section>
    </>
  );
};

export default ProfilePage;
