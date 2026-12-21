import React from 'react';
import { Link } from 'react-router-dom';
import { guideFor } from '../data/guides';
import { aqiColor, category, level, shortName } from '../services/aqi';
import { formatHour, HEALTH_NOTE, personalAdvice, type Profile } from '../services/profile';
import { timeAgo } from '../services/http';
import { isOffline } from '../services/airData';
import { AlertIcon, RefreshIcon } from './icons';

// Shared pieces of the design system. Colours come from the tokens in index.css; AQI colours are the EPA ones.

export const tint = (aqi: number) => `rgb(var(--tint-${level(aqi)}))`;

/** EPA colour swatch plus the category name: colour is never the only signal. */
export const AqiBadge: React.FC<{ aqi: number; short?: boolean; className?: string }> = ({ aqi, short, className = '' }) => (
  <span className={`inline-flex items-center gap-2 ${className}`}>
    <span className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-ink/25" style={{ background: aqiColor(aqi) }} aria-hidden="true" />
    <span>{short ? shortName(category(aqi)) : category(aqi)}</span>
  </span>
);

export const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => <div className={`skeleton ${className}`} aria-hidden="true" />;

export const Spinner: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <span className={`inline-block rounded-full border-2 border-current border-t-transparent animate-spin ${className}`} aria-hidden="true" />
);

export const PageHeader: React.FC<{ title: string; sub?: React.ReactNode; actions?: React.ReactNode }> = ({ title, sub, actions }) => (
  <header className="flex flex-wrap items-end justify-between gap-4 mb-6 md:mb-8">
    <div className="min-w-0 max-w-2xl">
      <h1 className="h-page">{title}</h1>
      {sub && <p className="mt-2 text-muted text-[17px]">{sub}</p>}
    </div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </header>
);

export const EmptyState: React.FC<{ icon?: React.ReactNode; title: string; body?: React.ReactNode; action?: React.ReactNode }> = ({ icon, title, body, action }) => (
  <div className="flex flex-col items-start gap-3 rounded-card border border-dashed border-line p-6">
    {icon && <span className="text-muted">{icon}</span>}
    <p className="h-section">{title}</p>
    {body && <p className="text-muted max-w-prose">{body}</p>}
    {action}
  </div>
);

export const ErrorState: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div role="alert" className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-card border border-danger/40 bg-danger/5 p-4">
    <AlertIcon className="w-5 h-5 text-danger shrink-0" />
    <p className="flex-1 text-ink">{message}</p>
    {onRetry && <button onClick={onRetry} className="btn btn-secondary btn-sm"><RefreshIcon className="w-4 h-4" />Try again</button>}
  </div>
);

/** Every error shows a warning icon with its words, never colour alone. */
export const ErrorText: React.FC<{ className?: string; children: React.ReactNode }> = ({ className = '', children }) => (
  <p role="alert" className={`flex items-start gap-2 text-danger font-semibold ${className}`}>
    <AlertIcon className="w-5 h-5 mt-0.5 shrink-0" />
    <span>{children}</span>
  </p>
);

/** Any address that is not a GeoTrace screen. The Worker sends it with a 404 status (cloudflare/worker.js). */
export const NotFoundPage: React.FC = () => (
  <div className="max-w-xl pt-6 space-y-4">
    <p className="font-mono text-sm text-muted">404</p>
    <h1 className="h-page">There's nothing on this page</h1>
    <p className="text-muted">The address may be mistyped, or the page has moved. GeoTrace has no sign-in or admin pages: everything you keep is in this browser.</p>
    <div className="flex flex-wrap gap-2">
      <Link to="/dashboard" className="btn btn-primary">Go to the dashboard</Link>
      <Link to="/more" className="btn btn-secondary">All screens</Link>
    </div>
  </div>
);

/** A radio group drawn as buttons. Keyboard: Tab into the group, arrows move, as native radios do. */
export function Segmented<T extends string | number>({ label, value, options, onChange, name }: {
  label: string; name: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="inline-flex flex-wrap rounded-md bg-sunken p-1 gap-1">
        {options.map(o => (
          <label key={String(o.value)} className={`relative cursor-pointer rounded-lg px-3.5 h-9 inline-flex items-center text-sm font-semibold transition-colors ${value === o.value ? 'bg-surface text-ink shadow-lift' : 'text-muted hover:text-ink'}`}>
            <input type="radio" name={name} className="sr-only" checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The alert banner when the air reaches the person's alert level now or later today. */
export const AlertBanner: React.FC<{ alert: { when: 'now' | 'later'; aqi: number; time: string } | null; profile: Profile }> = ({ alert, profile }) => {
  if (!alert) return null;
  return (
    <div role="status" className="flex items-start gap-3 rounded-card p-4 border border-ink/15" style={{ background: tint(alert.aqi) }}>
      <AlertIcon className="w-5 h-5 mt-0.5 shrink-0" />
      <p>
        <strong className="font-semibold">{alert.when === 'now' ? 'At your alert level now.' : `Forecast to reach your alert level around ${formatHour(alert.time, profile.clock)}.`}</strong>{' '}
        AQI {alert.aqi} ({category(alert.aqi)}). Your alert is set at AQI {profile.alertAt}; change it in Settings.
      </p>
    </div>
  );
};

/** What the air means for this person: EPA guidance for everyone or for their sensitive groups. */
export const Advice: React.FC<{ aqi: number; profile: Profile }> = ({ aqi, profile }) => {
  const a = personalAdvice(aqi, profile.sensitivities);
  return (
    <div className="space-y-2">
      <p className="text-[17px] leading-relaxed">{a.headline}</p>
      {a.notes.length > 0 && <ul className="space-y-1.5 text-[15px] list-disc pl-5 marker:text-muted">{a.notes.map(n => <li key={n}>{n}</li>)}</ul>}
      <p className="text-sm text-muted">{profile.sensitivities.length ? 'Based on the groups you chose in Settings. ' : ''}{HEALTH_NOTE}</p>
    </div>
  );
};

/** Hour-by-hour AQI as bars in the EPA colours, with the values available to screen readers as a list. */
export const HourBars: React.FC<{ hours: { time: string; aqi: number }[]; clock: Profile['clock']; label: string }> = ({ hours, clock, label }) => {
  if (!hours.length) return <p className="text-muted">No forecast hours came back for this place.</p>;
  const top = Math.max(150, ...hours.map(h => h.aqi));
  const every = hours.length > 12 ? 6 : 3;
  return (
    <figure className="overflow-x-clip">{/* hover labels of the edge hours must not widen a 320 px screen */}
      <figcaption className="sr-only">{label}</figcaption>
      <ol className="flex items-end gap-[3px] h-32" aria-label={label}>
        {hours.map((h, i) => (
          <li key={h.time + i} className="flex-1 h-full flex flex-col justify-end group relative">
            <span className="sr-only">{formatHour(h.time, clock)}: AQI {h.aqi}, {category(h.aqi)}</span>
            <span className="bar-rise block rounded-t-[3px] ring-1 ring-inset ring-ink/15" style={{ height: `${Math.max(4, (h.aqi / top) * 100)}%`, background: aqiColor(h.aqi), animationDelay: `${i * 14}ms` }} aria-hidden="true" />
            <span aria-hidden="true" className="pointer-events-none absolute bottom-full mb-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-ink text-canvas text-xs px-2 py-1 opacity-0 group-hover:opacity-100 transition-opacity tabular">{formatHour(h.time, clock)} · {h.aqi}</span>
          </li>
        ))}
      </ol>
      <div className="relative h-5 mt-1.5 text-xs text-muted tabular" aria-hidden="true">
        {hours.map((h, i) => i % every === 0 && (
          <span key={h.time + i} className="absolute top-0 whitespace-nowrap" style={{ left: `${(i / hours.length) * 100}%` }}>{i === 0 ? 'Now' : formatHour(h.time, clock)}</span>
        ))}
      </div>
    </figure>
  );
};

/** The six EPA categories as a key. With onToggle it filters (pressed = shown). */
export const AqiLegend: React.FC<{ hidden?: number[]; onToggle?: (level: number) => void; counts?: number[]; missing?: number }> = ({ hidden = [], onToggle, counts, missing }) => {
  const items = [25, 75, 125, 175, 250, 350];
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="AQI categories">
      {items.map((a, lvl) => {
        const shown = !hidden.includes(lvl);
        const body = <><span className="w-2.5 h-2.5 rounded-full ring-1 ring-ink/25" style={{ background: aqiColor(a), opacity: shown ? 1 : 0.35 }} aria-hidden="true" />{shortName(category(a))}{counts && <span className="text-muted tabular">{counts[lvl]}</span>}</>;
        return (
          <li key={lvl}>
            {onToggle
              ? <button type="button" aria-pressed={shown} onClick={() => onToggle(lvl)} className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-sm transition-colors ${shown ? 'border-line bg-surface text-ink' : 'border-dashed border-line text-muted line-through'}`}>{body}</button>
              : <span className="inline-flex items-center gap-1.5 h-8 px-2.5 text-sm">{body}</span>}
          </li>
        );
      })}
      {missing ? <li><span className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-dashed border-line text-sm text-muted" title="Every main pollutant read 0, which usually means the model's data is missing"><span className="w-2.5 h-2.5 rounded-full ring-1 ring-ink/25 bg-surface" aria-hidden="true" />Data probably missing <span className="tabular">{missing}</span></span></li> : null}
    </ul>
  );
};

/** In place of the big AQI number when every main pollutant read 0 (aqi.modelGap): no number is shown for it. */
export const MissingReading: React.FC = () => (
  <div role="status" className="space-y-1.5">
    <p className="font-display text-3xl font-semibold leading-tight">Data probably missing</p>
    <p className="text-[15px] text-ink/80 max-w-prose">The air model returned 0 for every pollutant here at this hour. That usually means its data is missing, not that the air is perfectly clean, so no AQI or advice is shown. Try again later or look at a nearby place.</p>
  </div>
);
export const MISSING_TINT = 'rgb(var(--sunken))';

/** Source credit, worded as a sentence. */
export const Source: React.FC<{ updated?: string; clock?: Profile['clock'] }> = ({ updated, clock = '24h' }) => (
  <p className="text-sm text-muted">
    {updated ? `Updated ${formatHour(updated.slice(11, 16), clock)} local time. ` : ''}Data from the Copernicus Atmosphere Monitoring Service model (about 10 to 40 km grid) via Open-Meteo. It is a model estimate, not a sensor next to you.
  </p>
);

/** Whether the browser says it is online, kept up to date. */
export function useOnline(): boolean {
  const [online, setOnline] = React.useState(() => !isOffline());
  React.useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return online;
}

/** Shown when the numbers are an older saved copy because the live service could not be reached. */
export const StaleNote: React.FC<{ at?: number; stale?: boolean; onRetry?: () => void; className?: string }> = ({ at, stale, onRetry, className = '' }) => {
  if (!stale || !at) return null;
  return (
    <div role="status" className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-card border border-line bg-sunken px-4 py-3 text-[15px] ${className}`}>
      <AlertIcon className="w-5 h-5 shrink-0 text-muted" />
      <p className="flex-1 min-w-[12rem]"><strong className="font-semibold">Updated {timeAgo(at)}.</strong> {isOffline() ? 'You seem to be offline, so' : 'The live service is not answering, so'} these are the last saved numbers.</p>
      {onRetry && <button onClick={onRetry} className="btn btn-secondary btn-sm"><RefreshIcon className="w-4 h-4" />Try again</button>}
    </div>
  );
};

/** A "Things to watch" item: its title, and a link to the guide when it is about one pollutant. */
export const HazardTitle: React.FC<{ title: string }> = ({ title }) => {
  const g = guideFor(title.match(/\(([^)]+)\)/)?.[1] ?? title);
  return <p className="font-semibold">{title}{g && <> <Link to={`/guides/${g.id}`} className="link text-sm font-normal ml-1">About {g.short}</Link></>}</p>;
};

/** A pollutant name that opens its guide (PM2.5, O₃...). Names without a guide are shown as plain text. */
export const PollutantLink: React.FC<{ name: string; children?: React.ReactNode; className?: string }> = ({ name, children, className = '' }) => {
  const g = guideFor(name);
  return g ? <Link to={`/guides/${g.id}`} className={`link ${className}`} title={`About ${g.name.toLowerCase()} (${g.short})`}>{children ?? name}</Link> : <span className={className}>{children ?? name}</span>;
};
