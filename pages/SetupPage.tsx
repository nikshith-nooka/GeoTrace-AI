import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ALERT_LEVELS, saveProfile, SENSITIVITIES, useProfile, type Profile, type Sensitivity } from '../services/profile';
import { majorCities } from '../data/cities';
import { Wordmark } from '../components/AppShell';
import { PlaceSearch } from '../components/PlaceSearch';
import { Segmented } from '../components/ui';
import { CheckIcon, PinIcon } from '../components/icons';

/** Optional first-run setup. Each answer is used right away (see services/profile.ts) and can be changed in Settings. */
const SetupPage: React.FC = () => {
  const navigate = useNavigate();
  const saved = useProfile();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Profile>(saved);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [step]);

  const set = (patch: Partial<Profile>) => setDraft(d => ({ ...d, ...patch }));
  const finish = (setup: 'done' | 'skipped') => { saveProfile(setup === 'done' ? { ...draft, setup } : { setup }); navigate('/dashboard', { replace: true }); };
  const toggle = (id: Sensitivity) => set({ sensitivities: draft.sensitivities.includes(id) ? draft.sensitivities.filter(s => s !== id) : [...draft.sensitivities, id] });

  const steps = [
    {
      title: 'Which place should we watch?',
      sub: 'Your dashboard shows this place first. Pick one of these, search, or use your location.',
      body: (
        <div className="space-y-5">
          <PlaceSearch onPick={p => set({ homeCity: p })} />
          <div className="flex flex-wrap gap-2">
            {majorCities.map(c => {
              const on = draft.homeCity?.name === `${c.name}, ${c.country}`;
              return <button key={c.name} type="button" aria-pressed={on} onClick={() => set({ homeCity: { name: `${c.name}, ${c.country}`, lat: c.lat, lng: c.lng } })} className={`btn btn-sm ${on ? 'btn-primary' : 'btn-secondary'}`}>{c.name}</button>;
            })}
          </div>
          {draft.homeCity && <p className="flex items-center gap-2 font-semibold"><PinIcon className="w-5 h-5 text-brand" />{draft.homeCity.name}</p>}
        </div>
      ),
    },
    {
      title: 'Does anyone at home need extra care?',
      sub: 'Choose any that apply. We show the US EPA guidance for these groups. This is general guidance, never a diagnosis.',
      body: (
        <fieldset className="grid sm:grid-cols-2 gap-2">
          <legend className="sr-only">Sensitive groups</legend>
          {SENSITIVITIES.map(s => {
            const on = draft.sensitivities.includes(s.id);
            return (
              <label key={s.id} className={`flex items-start gap-3 p-3.5 rounded-md border cursor-pointer transition-colors ${on ? 'border-brand bg-brand/5' : 'border-line bg-surface hover:bg-sunken'}`}>
                <input type="checkbox" className="sr-only peer" checked={on} onChange={() => toggle(s.id)} />
                <span className={`mt-0.5 w-5 h-5 rounded-md border grid place-items-center shrink-0 peer-focus-visible:ring-2 peer-focus-visible:ring-brand ${on ? 'bg-brand border-brand text-on-brand' : 'border-line'}`}>{on && <CheckIcon className="w-3.5 h-3.5" />}</span>
                <span><span className="block font-semibold">{s.label}</span><span className="text-sm text-muted">{s.hint}</span></span>
              </label>
            );
          })}
        </fieldset>
      ),
    },
    {
      title: 'How should we show distances and times?',
      sub: 'Used for nearby hospitals and parks, and for every forecast hour.',
      body: (
        <div className="space-y-5">
          <Segmented name="distance" label="Distance" value={draft.distance} onChange={v => set({ distance: v })} options={[{ value: 'km', label: 'Kilometres' }, { value: 'mi', label: 'Miles' }]} />
          <Segmented name="clock" label="Clock" value={draft.clock} onChange={v => set({ clock: v })} options={[{ value: '24h', label: '24-hour (14:00)' }, { value: '12h', label: '12-hour (2 pm)' }]} />
        </div>
      ),
    },
    {
      title: 'When should we warn you?',
      sub: 'Your dashboard and every report show a warning when the air now, or in the next 24 hours, reaches this level.',
      body: (
        <fieldset className="space-y-2">
          <legend className="sr-only">Alert level</legend>
          {ALERT_LEVELS.map(a => (
            <label key={a.aqi} className={`flex items-center gap-3 p-3.5 rounded-md border cursor-pointer ${draft.alertAt === a.aqi ? 'border-brand bg-brand/5' : 'border-line bg-surface hover:bg-sunken'}`}>
              <input type="radio" name="alert" className="accent-[rgb(var(--brand))] w-4 h-4" checked={draft.alertAt === a.aqi} onChange={() => set({ alertAt: a.aqi })} />
              <span><span className="block font-semibold">{a.label}</span><span className="text-sm text-muted">{a.hint}</span></span>
            </label>
          ))}
        </fieldset>
      ),
    },
  ];
  const s = steps[step];
  const last = step === steps.length - 1;

  return (
    <div className="min-h-[100dvh] bg-canvas text-ink flex flex-col">
      <header className="flex items-center justify-between px-5 sm:px-10 h-16 border-b border-line">
        <Wordmark />
        <button onClick={() => finish('skipped')} className="btn btn-ghost btn-sm">Skip setup</button>
      </header>
      <main className="flex-1 w-full max-w-xl mx-auto px-5 py-10">
        <p className="text-sm font-semibold text-muted">Step {step + 1} of {steps.length}</p>
        <div className="mt-2 h-1.5 rounded-full bg-sunken overflow-hidden" role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={step + 1} aria-label="Setup progress">
          <div className="h-full bg-brand rounded-full transition-[width] duration-300 ease-out" style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
        </div>
        <h1 ref={heading} tabIndex={-1} className="h-page mt-8 outline-none">{s.title}</h1>
        <p className="mt-2 text-muted text-[17px]">{s.sub}</p>
        <div className="mt-8">{s.body}</div>
        <div className="mt-10 flex items-center gap-2">
          {step > 0 && <button onClick={() => setStep(step - 1)} className="btn btn-secondary">Back</button>}
          <button onClick={() => (last ? finish('done') : setStep(step + 1))} className="btn btn-primary ml-auto">{last ? 'Finish' : 'Continue'}</button>
        </div>
        <p className="mt-6 hint">Every answer is optional and can be changed later in Settings.</p>
      </main>
    </div>
  );
};

export default SetupPage;
