import { useEffect } from 'react';
import { fetchAirMany } from '../services/airData';
import { category } from '../services/aqi';
import { useSession } from '../services/accounts';
import { alertForPlace, notifyOnce, notifyPermission, placesToWatch } from '../services/notify';
import { formatHour, useProfile } from '../services/profile';

const EVERY_MS = 30 * 60_000;

/**
 * While the app is open and the person turned notifications on, checks the forecast for their places every
 * 30 minutes (through the shared cache, so usually no extra request) and shows one browser notification per
 * new alert. Nothing runs when the tab is closed: there is no server.
 */
export function AlertWatcher() {
  const profile = useProfile();
  const session = useSession();
  useEffect(() => {
    if (!session || !profile.notify || notifyPermission() !== 'granted') return;
    let live = true;
    const check = async () => {
      try {
        const places = await placesToWatch(profile);
        const { places: airs } = await fetchAirMany(places);
        if (!live) return;
        places.forEach((p, i) => {
          const a = airs[i] && alertForPlace(airs[i], p.alertAt);
          if (!a) return;
          const day = airs[i].current.time.slice(0, 10);
          const when = a.when === 'now' ? 'now' : `around ${formatHour(a.time, profile.clock)}`;
          notifyOnce(`${p.key}-${day}-${a.when === 'now' ? 'now' : a.time}`, `Air alert: ${p.name}`, `AQI ${a.aqi} (${category(a.aqi)}) ${when}. Your alert level here is ${p.alertAt}.`);
        });
      } catch { /* offline or busy: try again next time */ }
    };
    check();
    const timer = setInterval(check, EVERY_MS);
    return () => { live = false; clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, profile.notify, profile.alertAt, profile.homeCity, profile.clock]);
  return null;
}
