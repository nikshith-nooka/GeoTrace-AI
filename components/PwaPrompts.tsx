/// <reference types="vite-plugin-pwa/react" />
import React, { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { CloseIcon, DownloadIcon, RefreshIcon } from './icons';

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
const DISMISSED = 'geotrace_install_dismissed';

/**
 * Stores the whole welcome video once, the file this browser plays (the first <source> it can play, as on the
 * welcome screen), so the service worker can play it from there offline (see 'intro-video' in vite.config.ts).
 */
function keepWelcomeVideo() {
  if (typeof caches === 'undefined') return;
  const url = `${import.meta.env.BASE_URL}video/temelin.${document.createElement('video').canPlayType('video/webm') ? 'webm' : 'mov'}`;
  caches.open('intro-video').then(async c => { if (!(await c.match(url))) await c.add(url); }).catch(() => {});
}

/**
 * Offline support, shown inside the app (never on the intro): registers the service worker, offers a reload when
 * a new version is ready, says once when the app is ready to work offline, keeps the welcome video for offline use, and offers to install the app where the
 * browser allows it (until dismissed).
 */
export const PwaPrompts: React.FC = () => {
  const { needRefresh: [needRefresh, setNeedRefresh], offlineReady: [offlineReady, setOfflineReady], updateServiceWorker } = useRegisterSW({ onRegisteredSW: keepWelcomeVideo });
  const [install, setInstall] = useState<InstallEvent | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); if (localStorage.getItem(DISMISSED) !== '1') setInstall(e as InstallEvent); };
    const onInstalled = () => setInstall(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);
  useEffect(() => { if (offlineReady) { const t = setTimeout(() => setOfflineReady(false), 8000); return () => clearTimeout(t); } }, [offlineReady, setOfflineReady]);

  const card = 'panel shadow-float p-4 flex items-start gap-3 w-[min(24rem,calc(100vw-2rem))]';
  if (!needRefresh && !offlineReady && !install) return null;
  return (
    <div className="fixed z-50 right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] lg:bottom-4 space-y-2" role="region" aria-label="App updates">
      {needRefresh && (
        <div role="alert" className={card}>
          <RefreshIcon className="w-5 h-5 text-brand shrink-0 mt-0.5" />
          <div className="flex-1"><p className="font-semibold">A new version of GeoTrace is ready</p><p className="text-sm text-muted">Reload to use it. Your places and settings stay as they are.</p>
            <div className="mt-3 flex gap-2"><button onClick={() => updateServiceWorker(true)} className="btn btn-primary btn-sm">Reload</button><button onClick={() => setNeedRefresh(false)} className="btn btn-ghost btn-sm">Later</button></div>
          </div>
        </div>
      )}
      {offlineReady && !needRefresh && (
        <div role="status" className={card}>
          <DownloadIcon className="w-5 h-5 text-brand shrink-0 mt-0.5" />
          <p className="flex-1 text-[15px]"><strong className="font-semibold">Ready to work offline.</strong> Screens, chat and your last air data now open without a connection.</p>
          <button onClick={() => setOfflineReady(false)} className="btn btn-ghost btn-icon h-8 w-8" aria-label="Close"><CloseIcon className="w-4 h-4" /></button>
        </div>
      )}
      {install && !needRefresh && (
        <div className={card}>
          <DownloadIcon className="w-5 h-5 text-brand shrink-0 mt-0.5" />
          <div className="flex-1"><p className="font-semibold">Install GeoTrace</p><p className="text-sm text-muted">Open it from your home screen or dock, and use it offline.</p>
            <div className="mt-3 flex gap-2">
              <button onClick={async () => { await install.prompt(); await install.userChoice; setInstall(null); }} className="btn btn-primary btn-sm">Install</button>
              <button onClick={() => { localStorage.setItem(DISMISSED, '1'); setInstall(null); }} className="btn btn-ghost btn-sm">Not now</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
