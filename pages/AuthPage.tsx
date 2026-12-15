import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AccountError, continueAsGuest, createAccount, signIn } from '../services/accounts';
import { loadProfile } from '../services/profile';
import { Wordmark } from '../components/AppShell';
import { Spinner } from '../components/ui';

/** Sign in, create an account, or continue as a guest. Accounts live in this browser only. */
const AuthPage: React.FC<{ mode: 'signin' | 'signup' }> = ({ mode }) => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<{ field: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';

  const done = () => {
    const next = params.get('next');
    navigate(loadProfile().setup === null ? '/setup' : next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard', { replace: true });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      if (signup) await createAccount(email, name, password); else await signIn(email, password);
      done();
    } catch (err) {
      setError(err instanceof AccountError ? { field: err.field, text: err.message } : { field: 'form', text: 'Something went wrong while saving on this device. Please try again.' });
    } finally { setBusy(false); }
  };

  const fieldError = (f: string) => (error?.field === f ? <p id={`${f}-err`} className="mt-1.5 text-sm text-danger">{error.text}</p> : null);

  return (
    <div className="min-h-[100dvh] bg-canvas text-ink grid lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Link to="/" aria-label="GeoTrace welcome screen"><Wordmark /></Link>
        <main className="flex-1 flex flex-col justify-center max-w-sm w-full mx-auto py-10">
          <h1 className="h-page">{signup ? 'Create an account' : 'Sign in'}</h1>
          <p className="mt-2 text-muted">{signup ? 'Keep your home city, saved places and settings. This is a local account: it lives in this browser only, is not backed up, and keeps your places apart from other people who use this browser. It is not encrypted.' : 'Welcome back. Accounts are stored in this browser only.'}</p>
          <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
            <div>
              <label htmlFor="email" className="label">Email</label>
              <input id="email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} className="field" aria-invalid={error?.field === 'email'} aria-describedby={error?.field === 'email' ? 'email-err' : undefined} />
              {fieldError('email')}
            </div>
            {signup && (
              <div>
                <label htmlFor="name" className="label">Your name</label>
                <input id="name" autoComplete="name" required value={name} onChange={e => setName(e.target.value)} className="field" aria-invalid={error?.field === 'name'} aria-describedby={error?.field === 'name' ? 'name-err' : undefined} />
                {fieldError('name')}
              </div>
            )}
            <div>
              <label htmlFor="password" className="label">Password</label>
              <input id="password" type="password" autoComplete={signup ? 'new-password' : 'current-password'} required value={password} onChange={e => setPassword(e.target.value)} className="field" aria-invalid={error?.field === 'password'} aria-describedby={signup ? 'pw-hint' : undefined} />
              {signup && <p id="pw-hint" className="hint mt-1.5">At least 8 characters. There is no password reset, because nothing leaves this device.</p>}
              {fieldError('password')}
            </div>
            {error?.field === 'form' && <p role="alert" className="text-sm text-danger">{error.text}</p>}
            <button type="submit" disabled={busy} className="btn btn-primary w-full">{busy && <Spinner />}{signup ? 'Create account' : 'Sign in'}</button>
          </form>
          <div className="mt-6 space-y-3 text-[15px]">
            <p>{signup ? 'Already have an account? ' : 'New here? '}<Link className="link" to={`/${signup ? 'signin' : 'signup'}${params.get('next') ? `?next=${encodeURIComponent(params.get('next')!)}` : ''}`}>{signup ? 'Sign in' : 'Create an account'}</Link></p>
            <button onClick={() => { continueAsGuest(); done(); }} className="btn btn-secondary w-full">Continue as a guest</button>
            <p className="hint">A guest's places and settings are kept in this browser until you clear them.</p>
          </div>
        </main>
      </div>
      <div className="hidden lg:block relative overflow-hidden bg-[#0b1311]">
        <img src={`${import.meta.env.BASE_URL}img/earth-night.jpg`} alt="" className="absolute inset-0 w-full h-full object-cover opacity-80" />
        <div className="absolute inset-x-0 bottom-0 p-12 bg-gradient-to-t from-[#0b1311] to-transparent text-white">
          <p className="font-display text-3xl font-semibold max-w-md leading-tight">Live air quality for the places you care about.</p>
          <p className="mt-3 text-white/75 max-w-md">Forecasts, 30 days of history and plain guidance, from the Copernicus atmosphere model. Earth at night: NASA Black Marble.</p>
        </div>
      </div>
    </div>
  );
};

export default AuthPage;
