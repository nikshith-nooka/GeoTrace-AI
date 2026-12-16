import React from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { aqiColor, category, shortName } from '../services/aqi';
import { CATEGORY_NAMES, timesGuideline } from '../services/explore';
import { formatHour, type Profile } from '../services/profile';
import { useProfile } from '../services/profile';

// Charts drawn from data the app fetched. Each chart also has a plain table (or list) for screen readers.
// SVG attributes cannot read CSS variables, so the theme colours are read from the page at render time.
const token = (name: string) => `rgb(${getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim().split(/\s+/).join(',')})`;
const useColors = () => { useProfile(); return { ink: token('ink'), muted: token('muted'), line: token('line'), brand: token('brand'), surface: token('surface'), danger: token('danger') }; };

const tipStyle = (c: ReturnType<typeof useColors>) => ({ contentStyle: { background: c.surface, border: `1px solid ${c.line}`, borderRadius: 10, color: c.ink, fontSize: 14 }, labelStyle: { color: c.ink, fontWeight: 600 }, itemStyle: { color: c.ink } });
const SrTable: React.FC<{ caption: string; head: string[]; rows: (string | number)[][] }> = ({ caption, head, rows }) => (
  <div className="sr-only"><table><caption>{caption}</caption><thead><tr>{head.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j}>{v}</td>)}</tr>)}</tbody></table></div>
);

/** How many cities (or days) fall in each EPA category. */
export const CategoryBars: React.FC<{ counts: number[]; unit: string; caption: string }> = ({ counts, unit, caption }) => {
  const c = useColors();
  const data = CATEGORY_NAMES.map((name, i) => ({ name: shortName(name), n: counts[i], color: aqiColor([25, 75, 125, 175, 250, 350][i]) }));
  return (
    <figure>
      <div className="h-56" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart accessibilityLayer={false} data={data} layout="vertical" margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid horizontal={false} stroke={c.line} />
            <YAxis type="category" dataKey="name" width={140} tick={{ fill: c.muted, fontSize: 12 }} tickLine={false} axisLine={{ stroke: c.line }} interval={0} />
            <XAxis type="number" allowDecimals={false} tick={{ fill: c.muted, fontSize: 12 }} tickLine={false} axisLine={false} />
            <Tooltip cursor={{ fill: c.line, opacity: 0.4 }} formatter={(v: unknown) => [`${v} ${unit}`, 'Count']} {...tipStyle(c)} />
            <Bar dataKey="n" radius={[0, 4, 4, 0]} isAnimationActive={false}>{data.map(d => <Cell key={d.name} fill={d.color} stroke={c.ink} strokeOpacity={0.2} />)}</Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <SrTable caption={caption} head={['Category', unit]} rows={data.map(d => [d.name, d.n])} />
    </figure>
  );
};

/** Daily mean AQI over the past days for one or more places. Click a legend entry to hide it. */
export const DailyTrend: React.FC<{ series: { name: string; days: { date: string; aqi: number }[] }[] }> = ({ series }) => {
  const c = useColors();
  const [off, setOff] = React.useState<string[]>([]);
  const dates = [...new Set(series.flatMap(s => s.days.map(d => d.date)))].sort();
  const data = dates.map(date => Object.fromEntries([['date', date.slice(5)], ...series.map(s => [s.name, s.days.find(d => d.date === date)?.aqi ?? null])]));
  const colors = [c.brand, '#c2410c', '#0f766e', '#7c3aed', '#a16207', '#be185d']; // saved places compare up to six lines
  return (
    <figure>
      <div className="h-64" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart accessibilityLayer={false} data={data} margin={{ top: 8, right: 12, bottom: 0, left: -20 }}>
            <CartesianGrid vertical={false} stroke={c.line} />
            <XAxis dataKey="date" tick={{ fill: c.muted, fontSize: 12 }} tickLine={false} axisLine={{ stroke: c.line }} minTickGap={24} />
            <YAxis tick={{ fill: c.muted, fontSize: 12 }} tickLine={false} axisLine={false} />
            {[50, 100, 150].map(v => <ReferenceLine key={v} y={v} stroke={aqiColor(v + 1)} strokeDasharray="4 4" strokeOpacity={0.9} />)}
            <Tooltip formatter={(v: unknown, n: unknown) => [`AQI ${v} (${category(Number(v))})`, String(n)]} {...tipStyle(c)} />
            <Legend onClick={(e: { dataKey?: unknown }) => { const k = String(e.dataKey); setOff(o => (o.includes(k) ? o.filter(x => x !== k) : [...o, k])); }} wrapperStyle={{ cursor: 'pointer', color: c.ink, fontSize: 14 }} />
            {series.map((s, i) => <Line key={s.name} dataKey={s.name} hide={off.includes(s.name)} stroke={colors[i % colors.length]} strokeWidth={2.5} dot={false} connectNulls={false} type="monotone" isAnimationActive={false} />)}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="hint mt-1">Dashed lines mark the top of Good (50), Moderate (100) and Unhealthy for Sensitive Groups (150). Click a name in the legend to hide or show it.</p>
      <SrTable caption="Daily mean US AQI" head={['Date', ...series.map(s => s.name)]} rows={dates.map(d => [d, ...series.map(s => s.days.find(x => x.date === d)?.aqi ?? 'no data')])} />
    </figure>
  );
};

/** The usual day: mean AQI for each local hour. */
export const HourProfileChart: React.FC<{ hours: { hour: number; aqi: number | null; pm25: number | null }[]; clock: Profile['clock'] }> = ({ hours, clock }) => {
  const c = useColors();
  const data = hours.map(h => ({ label: formatHour(`${String(h.hour).padStart(2, '0')}:00`, clock), pm25: h.pm25 }));
  return (
    <figure>
      <div className="h-56" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart accessibilityLayer={false} data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
            <CartesianGrid vertical={false} stroke={c.line} />
            <XAxis dataKey="label" tick={{ fill: c.muted, fontSize: 11 }} tickLine={false} axisLine={{ stroke: c.line }} interval={2} />
            <YAxis tick={{ fill: c.muted, fontSize: 12 }} tickLine={false} axisLine={false} />
            <Tooltip cursor={{ fill: c.line, opacity: 0.4 }} formatter={(v: unknown) => [`${v} µg/m³`, 'Average PM2.5']} {...tipStyle(c)} />
            <Bar dataKey="pm25" radius={[3, 3, 0, 0]} fill={c.brand} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <SrTable caption="Average PM2.5 by hour of day, µg/m³" head={['Hour', 'PM2.5']} rows={data.map(d => [d.label, d.pm25 ?? 'no data'])} />
    </figure>
  );
};

/** Pollutant levels against their WHO guideline (the guideline is 1×). */
export const GuidelineBars: React.FC<{ rows: { name: string; value: number; guideline: number; measure: string; ratio: number }[] }> = ({ rows }) => {
  const c = useColors();
  const top = Math.ceil(Math.max(1, ...rows.map(r => r.ratio)));
  return (
    <figure>
      <div className="h-48" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart accessibilityLayer={false} data={rows} layout="vertical" margin={{ top: 4, right: 24, bottom: 0, left: 8 }}>
            <CartesianGrid horizontal={false} stroke={c.line} />
            <XAxis type="number" domain={[0, top]} ticks={Array.from({ length: top + 1 }, (_, i) => i)} tick={{ fill: c.muted, fontSize: 12 }} tickLine={false} axisLine={{ stroke: c.line }} tickFormatter={v => `${v}×`} />
            <YAxis type="category" dataKey="name" tick={{ fill: c.ink, fontSize: 13 }} tickLine={false} axisLine={false} width={48} />
            <ReferenceLine x={1} stroke={c.ink} strokeDasharray="4 4" label={{ value: 'WHO', fill: c.muted, fontSize: 12, position: 'top' }} />
            <Tooltip cursor={{ fill: c.line, opacity: 0.4 }} formatter={(v: unknown, _n: unknown, p: { payload?: { value: number; guideline: number; measure: string } }) => [`${timesGuideline(Number(v))} (${p.payload?.measure} ${p.payload?.value} µg/m³, guideline ${p.payload?.guideline})`, 'vs WHO']} {...tipStyle(c)} />
            <Bar dataKey="ratio" radius={[0, 4, 4, 0]} isAnimationActive={false}>{rows.map(r => <Cell key={r.name} fill={r.ratio > 1 ? c.danger : c.brand} />)}</Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <SrTable caption="30-day pollutant levels against WHO guidelines" head={['Pollutant', 'Measure', 'µg/m³', 'Guideline', 'Times guideline']} rows={rows.map(r => [r.name, r.measure, r.value, r.guideline, timesGuideline(r.ratio)])} />
    </figure>
  );
};
