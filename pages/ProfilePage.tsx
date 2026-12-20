import React from 'react';
import { Link } from 'react-router-dom';
import { ACTIVITIES, saveProfile, SENSITIVITIES, useProfile, type Activity, type Sensitivity } from '../services/profile';
import { PlaceSearch } from '../components/PlaceSearch';
import { PageHeader } from '../components/ui';
import { PinIcon } from '../components/icons';
import { useToast } from '../components/Toast';

/** Your home place, sensitive groups and outdoor activity. */
const ProfilePage: React.FC = () => {
  const profile = useProfile();
  const toast = useToast();
  const toggle = (id: Sensitivity) => saveProfile({ sensitivities: profile.sensitivities.includes(id) ? profile.sensitivities.filter(s => s !== id) : [...profile.sensitivities, id] });

  return (
    <>
      <PageHeader title="Profile" sub="Your home place, who needs extra care and what you do outdoors. Kept in this browser; there is no account." />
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
              <label key={a.id ?? 'none'} className={`inline-flex items-center gap-2 h-10 px-3.5 rounded-md border cursor-pointer text-[15px] ${profile.activity === a.id ? 'border-brand bg-brand/5 font-semibold' : 'border-line hover:bg-sunken'}`}>
                <input type="radio" name="activity" className="accent-[rgb(var(--brand))]" checked={profile.activity === a.id} onChange={() => saveProfile({ activity: a.id as Activity | null })} />{a.label}
              </label>
            ))}
          </fieldset>
        </section>
      </div>

      <p className="mt-6 hint">Everything here is kept in this browser only. <Link className="link" to="/your-data">See, download or delete your data</Link>.</p>
    </>
  );
};

export default ProfilePage;
