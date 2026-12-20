import React from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { AlertWatcher } from './AlertWatcher';
import { PwaPrompts } from './PwaPrompts';
import { saveProfile, useProfile } from '../services/profile';
import { AlertIcon, BookmarkIcon, CameraIcon, ChartIcon, ChatIcon, DatabaseIcon, GaugeIcon, GlobeIcon, InfoIcon, LayersIcon, LeafIcon, ListIcon, MenuIcon, SearchListIcon, SettingsIcon, UserIcon } from './icons';

export const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: GaugeIcon },
  { to: '/map', label: 'Map', icon: GlobeIcon },
  { to: '/search', label: 'Search', icon: SearchListIcon },
  { to: '/saved', label: 'Saved', icon: BookmarkIcon },
  { to: '/rankings', label: 'Rankings', icon: ListIcon },
  { to: '/compare', label: 'Compare', icon: LayersIcon },
  { to: '/data', label: 'Data and trends', icon: ChartIcon },
  { to: '/guides', label: 'Pollutant guides', icon: LeafIcon },
  { to: '/photo', label: 'Photo check', icon: CameraIcon },
  { to: '/ask', label: 'Ask', icon: ChatIcon },
];
const MOBILE_TABS = ['/dashboard', '/map', '/search', '/saved'];

export const Wordmark: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span className={`inline-flex items-center gap-2.5 ${className}`}>
    <svg viewBox="0 0 32 32" className="w-8 h-8" aria-hidden="true">
      <rect width="32" height="32" rx="8" className="fill-brand" />
      <circle cx="16" cy="16" r="9" fill="none" className="stroke-on-brand" strokeWidth="2.2" />
      <path d="M7 16h18M16 7c3 3 3 15 0 18M16 7c-3 3-3 15 0 18" fill="none" className="stroke-on-brand" strokeWidth="1.6" />
    </svg>
    <span className="font-display text-[1.35rem] font-semibold tracking-[-0.02em]">GeoTrace</span>
  </span>
);

/** The theme in use: the saved choice, or the system setting. */
export const resolvedTheme = (t: 'system' | 'light' | 'dark') =>
  t === 'system' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t;

/** Auto (follow the device), light or dark. Saved in this browser with the other settings. */
export const ThemeToggle: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { theme } = useProfile();
  return (
    <div role="radiogroup" aria-label="Theme" className={`inline-flex gap-0.5 rounded-md border border-line bg-sunken p-0.5 ${className}`}>
      {([['system', 'Auto'], ['light', 'Light'], ['dark', 'Dark']] as const).map(([v, label]) => (
        <button key={v} role="radio" aria-checked={theme === v} onClick={() => saveProfile({ theme: v })}
          className={`rounded px-2 h-7 text-xs font-semibold ${theme === v ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'}`}>{label}</button>
      ))}
    </div>
  );
};

const item = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 h-10 px-3 rounded-md text-[15px] font-semibold transition-colors ${isActive ? 'bg-brand/10 text-brand' : 'text-muted hover:text-ink hover:bg-sunken'}`;

/** Sidebar on wide screens, a bottom tab bar on phones. `bleed` gives the page the whole area (the map). */
export const AppShell: React.FC<{ children: React.ReactNode; bleed?: boolean }> = ({ children, bleed }) => {
  const { pathname } = useLocation();
  return (
    <div className="min-h-[100dvh] bg-canvas text-ink">
      <AlertWatcher />
      <PwaPrompts />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:z-[300] focus:top-3 focus:left-3 btn btn-primary">Skip to content</a>
      <aside className="hidden lg:flex fixed inset-y-0 left-0 w-60 flex-col border-r border-line bg-surface px-3 py-5 z-40">
        <Link to="/dashboard" className="px-2 mb-7" aria-label="GeoTrace dashboard"><Wordmark /></Link>
        <nav aria-label="Main" className="flex flex-col gap-0.5">
          {NAV.map(n => <NavLink key={n.to} to={n.to} className={item}><n.icon />{n.label}</NavLink>)}
        </nav>
        <div className="mt-auto flex flex-col gap-0.5 pt-4 border-t border-line">
          <NavLink to="/profile" className={item}><UserIcon />Profile</NavLink>
          <NavLink to="/your-data" className={item}><DatabaseIcon />Your data</NavLink>
          <NavLink to="/settings" className={item}><SettingsIcon />Settings</NavLink>
          <NavLink to="/about" className={item}><InfoIcon />About and sources</NavLink>
          <ThemeToggle className="mt-2 self-start" />
        </div>
      </aside>

      {!bleed && (
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-14 bg-canvas/90 backdrop-blur border-b border-line">
          <Link to="/dashboard" aria-label="GeoTrace dashboard"><Wordmark /></Link>
          <ThemeToggle />
        </header>
      )}

      <main id="main" className={bleed ? 'lg:pl-60 h-[100dvh]' : 'lg:pl-60 pb-28 lg:pb-12'}>
        <ScreenGuard path={pathname}>{bleed ? <div className="relative h-full">{children}</div> : <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 pt-6 lg:pt-10">{children}</div>}</ScreenGuard>
      </main>

      <nav aria-label="Main" className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-surface/95 backdrop-blur border-t border-line pb-[env(safe-area-inset-bottom)]">
        <ul className="grid grid-cols-5">
          {NAV.filter(n => MOBILE_TABS.includes(n.to)).map(n => (
            <li key={n.to}><NavLink to={n.to} className={({ isActive }) => `flex flex-col items-center gap-0.5 pt-2 pb-1.5 text-xs font-semibold ${isActive ? 'text-brand' : 'text-muted'}`}><n.icon />{n.label}</NavLink></li>
          ))}
          <li><NavLink to="/more" className={({ isActive }) => `flex flex-col items-center gap-0.5 pt-2 pb-1.5 text-xs font-semibold ${isActive || (['/rankings', '/compare', '/data', '/photo', '/ask', '/profile', '/settings', '/about', '/your-data'].includes(pathname) || pathname.startsWith('/guides')) ? 'text-brand' : 'text-muted'}`}><MenuIcon />More</NavLink></li>
        </ul>
      </nav>
    </div>
  );
};

/**
 * Never a blank screen: if a screen fails to load (say its code could not be downloaded while offline) or breaks
 * while drawing, this says so in plain words and offers a reload. Cleared when the route changes.
 */
export class ScreenGuard extends React.Component<{ children: React.ReactNode; path: string }, { failed: boolean; path: string }> {
  state = { failed: false, path: this.props.path };
  static getDerivedStateFromError() { return { failed: true }; }
  static getDerivedStateFromProps(p: { path: string }, s: { path: string }) { return p.path !== s.path ? { failed: false, path: p.path } : null; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="max-w-xl mx-auto px-4 pt-16 space-y-4">
        <h1 className="h-page flex items-center gap-3"><AlertIcon className="w-7 h-7 text-danger shrink-0" />This screen could not be shown</h1>
        <p className="text-muted">{typeof navigator !== 'undefined' && navigator.onLine === false ? 'You seem to be offline, and this screen has not been saved for offline use yet.' : 'Something went wrong while loading it. Your places and settings are safe.'} Reloading usually fixes it.</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => location.reload()} className="btn btn-primary">Reload</button>
          <Link to="/dashboard" className="btn btn-secondary">Go to Today</Link>
        </div>
      </div>
    );
  }
}
