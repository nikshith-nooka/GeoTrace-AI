import React, { useState, useEffect, lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import HomePage from './pages/HomePage';
import IntroSplash from './components/IntroSplash';
import { AppShell, resolvedTheme } from './components/AppShell';
import { ToastProvider } from './components/Toast';
import { Skeleton } from './components/ui';
import { continueAsGuest, currentSession, signOut, useSession } from './services/accounts';
import { useProfile } from './services/profile';
import AuthPage from './pages/AuthPage';
import SetupPage from './pages/SetupPage';
import DashboardPage from './pages/DashboardPage';
import SavedPage from './pages/SavedPage';
import ProfilePage from './pages/ProfilePage';
import SettingsPage from './pages/SettingsPage';
import AboutPage from './pages/AboutPage';
import MorePage from './pages/MorePage';

// Heavy screens load on first visit: the globe (three.js), the charts (Recharts) and the on-device models.
const GlobePage = lazy(() => import('./pages/GlobePage'));
const SearchPage = lazy(() => import('./pages/SearchPage'));
const DataPage = lazy(() => import('./pages/DataPage'));
const PhotoPage = lazy(() => import('./pages/PhotoPage'));
const AskPage = lazy(() => import('./pages/AskPage'));

// The earlier "login" was a switch kept on the device; treat it as a guest session so nobody is signed out.
if (localStorage.getItem('geotrace_signed_in') === '1' && !currentSession()) continueAsGuest();
localStorage.removeItem('geotrace_signed_in');

const Loading = () => <div className="space-y-4" aria-label="Loading"><Skeleton className="h-10 w-64" /><Skeleton className="h-48" /><Skeleton className="h-32" /></div>;

const App: React.FC = () => {
  // The intro: shown for 4.5 s on every load, then the app. Kept exactly as it was (see tests/intro.test.ts).
  const [showSplash, setShowSplash] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();
  const session = useSession();
  const profile = useProfile();

  useEffect(() => {
    const timer = setTimeout(() => {
      setShowSplash(false);
    }, 4500); 
    return () => clearTimeout(timer);
  }, []);

  // Light or dark theme for the app (the intro and welcome screen are always dark, as before).
  useEffect(() => {
    const apply = () => { document.documentElement.dataset.theme = resolvedTheme(profile.theme); };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [profile.theme]);

  if (showSplash) {
    return <div className="intro-legacy"><IntroSplash /></div>;
  }

  const openApp = () => {
    navigate(session ? '/dashboard' : '/signin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const leave = () => {
    signOut();
    navigate('/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const shell = (page: React.ReactNode, bleed = false) => <AppShell bleed={bleed}><Suspense fallback={<Loading />}>{page}</Suspense></AppShell>;
  const needsSession = (page: React.ReactNode) => (session ? page : <Navigate to={`/signin?next=${encodeURIComponent(location.pathname)}`} replace />);

  return (
    <ToastProvider>
      <Routes>
        <Route path="/" element={
          <div className="intro-legacy min-h-screen bg-[#010409] text-white flex flex-col selection:bg-sky-500/30 overflow-x-hidden">
            <Navbar isLoggedIn={!!session} onLogin={openApp} onLogout={leave} />
            <main className="flex-grow"><HomePage onExplore={() => navigate('/map')} onLogin={openApp} /></main>
            <WelcomeFooter />
          </div>
        } />
        <Route path="/signin" element={<AuthPage mode="signin" />} />
        <Route path="/signup" element={<AuthPage mode="signup" />} />
        <Route path="/setup" element={needsSession(<SetupPage />)} />
        <Route path="/dashboard" element={needsSession(shell(<DashboardPage />))} />
        <Route path="/map" element={shell(<GlobePage />, true)} />
        <Route path="/explore" element={<Navigate to="/map" replace />} />
        <Route path="/search" element={shell(<SearchPage />)} />
        <Route path="/saved" element={needsSession(shell(<SavedPage />))} />
        <Route path="/data" element={shell(<DataPage />)} />
        <Route path="/photo" element={shell(<PhotoPage />)} />
        <Route path="/ask" element={shell(<AskPage />)} />
        <Route path="/profile" element={needsSession(shell(<ProfilePage />))} />
        <Route path="/settings" element={shell(<SettingsPage />)} />
        <Route path="/about" element={shell(<AboutPage />)} />
        <Route path="/more" element={shell(<MorePage />)} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ToastProvider>
  );
};

/** Below the welcome screen: where things are, in the welcome screen's own dark style. Every link works. */
const WelcomeFooter: React.FC = () => {
  const navigate = useNavigate();
  const links: [string, string][] = [['Explore the map', '/map'], ['Search places', '/search'], ['Photo haze check', '/photo'], ['Ask about clean air', '/ask'], ['About and data sources', '/about']];
  return (
    <footer id="contact" className="py-16 px-8 border-t border-white/5 bg-[#000]">
      <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-12">
        <div className="md:col-span-2 space-y-4">
          <p className="brand-font text-2xl font-bold text-white">GeoTrace</p>
          <p className="text-white/60 max-w-md text-sm leading-relaxed">Live air quality, forecasts and 30 days of history for any place on Earth, on a 3D globe. Free, no key, and your data stays on your device.</p>
          <p className="text-white/60 text-sm">Questions or problems: <a className="underline hover:text-white" href="https://github.com/nikshith-nooka/GeoTrace-AI/issues" target="_blank" rel="noreferrer">open an issue on GitHub</a>.</p>
        </div>
        <nav aria-label="Welcome" className="flex flex-col gap-3 text-sm text-white/70">
          {links.map(([label, to]) => <button key={to} onClick={() => navigate(to)} className="text-left hover:text-sky-300 transition-colors">{label}</button>)}
        </nav>
      </div>
      <p className="max-w-7xl mx-auto mt-12 text-xs text-white/50">Air data: Copernicus CAMS via Open-Meteo (free for non-commercial use). Places © OpenStreetMap contributors. Imagery © Esri. Home video: Temelin by Rkocman, CC BY-SA 4.0.</p>
    </footer>
  );
};

export default App;
