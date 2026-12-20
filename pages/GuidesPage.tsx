import React, { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { GUIDES } from '../data/guides';
import { ErrorText, PageHeader } from '../components/ui';
import { ArrowLeftIcon } from '../components/icons';

const List: React.FC<{ title: string; items: string[] }> = ({ title, items }) => (
  <section><h2 className="h-section mb-2">{title}</h2><ul className="list-disc pl-5 space-y-1.5 marker:text-muted">{items.map(i => <li key={i}>{i}</li>)}</ul></section>
);

/** Short, sourced guides to the six pollutants: all of them, or one at /guides/:id. */
const GuidesPage: React.FC = () => {
  const { id } = useParams();
  const g = GUIDES.find(x => x.id === id);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [id]);

  if (!g) return (
    <>
      <PageHeader title="Pollutant guides" sub="What each pollutant in your reports is, where it comes from, what it does to health and how to breathe less of it." />
      {id && <ErrorText className="mb-4">There is no guide called “{id}”. Here are all six.</ErrorText>}
      <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{GUIDES.map(x => (
        <li key={x.id}><Link to={`/guides/${x.id}`} className="panel p-5 block h-full hover:border-brand transition-colors">
          <p className="font-display text-2xl font-semibold">{x.short}</p>
          <p className="font-semibold">{x.name}</p>
          <p className="text-[15px] text-muted mt-1 line-clamp-3">{x.what}</p>
        </Link></li>
      ))}</ul>
      <p className="hint mt-6">Written for GeoTrace from public material by the US EPA and the World Health Organization; each guide links to its sources. General information, not medical advice.</p>
    </>
  );

  return (
    <article className="max-w-3xl">
      <Link to="/guides" className="btn btn-ghost btn-sm -ml-2 mb-3"><ArrowLeftIcon className="w-4 h-4" />All guides</Link>
      <PageHeader title={`${g.name} (${g.short})`} sub={g.what} />
      <div className="space-y-7 text-[16px] leading-relaxed">
        <List title="Where it comes from" items={g.sources} />
        <List title="What it does to health" items={g.health} />
        <List title="How to breathe less of it" items={g.reduce} />
        <section><h2 className="h-section mb-2">Guideline</h2><p>{g.guideline}</p></section>
        <section><h2 className="h-section mb-2">Sources and further reading</h2>
          <ul className="space-y-1.5">{g.links.map(l => <li key={l.href}><a href={l.href} target="_blank" rel="noreferrer noopener" className="link">{l.label}</a></li>)}</ul>
        </section>
        <p className="text-sm text-muted">Summarised in our own words; follow the links for the full text. General information, not medical advice. If you have symptoms, talk to a doctor.</p>
        <nav aria-label="Other guides" className="flex flex-wrap gap-2 pt-2">{GUIDES.filter(x => x.id !== g.id).map(x => <Link key={x.id} to={`/guides/${x.id}`} className="btn btn-secondary btn-sm">{x.short}</Link>)}</nav>
      </div>
    </article>
  );
};

export default GuidesPage;
