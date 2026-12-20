import React, { useState, useEffect, lazy, Suspense } from 'react';
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import HomePage from './pages/HomePage';
import IntroSplash from './components/IntroSplash';
import { AppShell, ScreenGuard, resolvedTheme } from './components/AppShell';
import { ToastProvider } from './components/Toast';
import { Skeleton } from './components/ui';
import { loadProfile, useProfile } from './services/profile';
import { pageOf, PAGES, titleOf } from './services/pages';
import { NotFoundPage } from './components/ui';
import DashboardPage from './pages/DashboardPage';

// Screens load on first visit: the globe (three.js), the charts (Recharts), the on-device models, and the
// smaller screens nobody needs at start-up.
const loadGlobe = () => import('./pages/GlobePage');
const GlobePage = lazy(loadGlobe);
const SetupPage = lazy(() => import('./pages/SetupPage'));
const SavedPage = lazy(() => import('./pages/SavedPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const MorePage = lazy(() => import('./pages/MorePage'));
const SearchPage = lazy(() => import('./pages/SearchPage'));
const DataPage = lazy(() => import('./pages/DataPage'));
const YourDataPage = lazy(() => import('./pages/YourDataPage'));
const PhotoPage = lazy(() => import('./pages/PhotoPage'));
const AskPage = lazy(() => import('./pages/AskPage'));
const RankingsPage = lazy(() => import('./pages/RankingsPage'));
const ComparePage = lazy(() => import('./pages/ComparePage'));
const GuidesPage = lazy(() => import('./pages/GuidesPage'));

// While the intro plays, fetch what the first screen will need, so it is ready when the intro ends. The live
// answers go into the shared request cache, where the screen's own identical request finds them.
(function warmUp() {
  const route = window.location.pathname.slice(import.meta.env.BASE_URL.length - 1);
  if (route.startsWith('/map')) {
    loadGlobe().catch(() => {});
    // The globe's picture of the Earth (0.7 to 1.5 MB) would otherwise only start downloading after the intro.
    const p = loadProfile();
    const night = p.mapTheme === 'night' || (p.mapTheme === 'auto' && resolvedTheme(p.theme) === 'dark');
    for (const f of night ? ['earth-night.jpg', 'night-sky.png'] : ['earth-blue-marble.jpg']) {
      const img = new Image();
      img.crossOrigin = 'anonymous'; // as the globe asks for it, so the browser reuses this download
      img.src = `${import.meta.env.BASE_URL}img/${f}`;
    }
    Promise.all([import('./services/airData'), import('./data/cities')]).then(([a, c]) => a.currentAqiManyWithTime(c.dotCities)).catch(() => {});
  } else if (route.startsWith('/dashboard')) {
    Promise.all([import('./services/airData'), import('./services/notify')]).then(([a, n]) => {
      const profile = loadProfile();
      if (profile.homeCity) a.fetchAir(profile.homeCity.lat, profile.homeCity.lng).catch(() => {});
      return n.placesToWatch(profile).then(a.fetchAirMany);
    }).catch(() => {});
  }
})();

const Loading = () => <div className="space-y-4" aria-label="Loading"><Skeleton className="h-10 w-64" /><Skeleton className="h-48" /><Skeleton className="h-32" /></div>;

const App: React.FC = () => {
  // The intro: shown for 4.5 s on every load, then the app. Kept exactly as it was (see tests/intro.test.ts).
  const [showSplash, setShowSplash] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();
  // Guest-only: the protected welcome navbar keeps its original "Login" button, which now simply opens the app.
  const session = false;
  const profile = useProfile();

  useEffect(() => {
    const timer = setTimeout(() => {
      setShowSplash(false);
    }, 4500); 
    return () => clearTimeout(timer);
  }, []);

  // Each screen's tab title and description (services/pages.ts).
  useEffect(() => {
    const page = pageOf(location.pathname);
    document.title = titleOf(location.pathname);
    document.querySelector('meta[name="description"]')?.setAttribute('content', page ? PAGES[page].description : 'There is no GeoTrace screen at this address.');
  }, [location.pathname]);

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
    navigate(loadProfile().setup === null ? '/setup' : '/dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const leave = () => navigate('/'); // never shown: the navbar's logout button needs a signed-in session

  const shell = (page: React.ReactNode, bleed = false) => <AppShell bleed={bleed}><Suspense fallback={<Loading />}>{page}</Suspense></AppShell>;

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
        <Route path="/setup" element={<ScreenGuard path="/setup"><Suspense fallback={<Loading />}><SetupPage /></Suspense></ScreenGuard>} />
        <Route path="/dashboard" element={shell(<DashboardPage />)} />
        <Route path="/map" element={shell(<GlobePage />, true)} />
        <Route path="/search" element={shell(<SearchPage />)} />
        <Route path="/saved" element={shell(<SavedPage />)} />
        <Route path="/data" element={shell(<DataPage />)} />
        <Route path="/rankings" element={shell(<RankingsPage />)} />
        <Route path="/compare" element={shell(<ComparePage />)} />
        <Route path="/guides" element={shell(<GuidesPage />)} />
        <Route path="/guides/:id" element={pageOf(location.pathname) ? shell(<GuidesPage />) : shell(<NotFoundPage />)} />
        <Route path="/photo" element={shell(<PhotoPage />)} />
        <Route path="/ask" element={shell(<AskPage />)} />
        <Route path="/profile" element={shell(<ProfilePage />)} />
        <Route path="/your-data" element={shell(<YourDataPage />)} />
        <Route path="/settings" element={shell(<SettingsPage />)} />
        <Route path="/about" element={shell(<AboutPage />)} />
        <Route path="/more" element={shell(<MorePage />)} />
        <Route path="*" element={shell(<NotFoundPage />)} />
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
