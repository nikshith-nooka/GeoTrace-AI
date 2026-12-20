import React from 'react';
import { Link } from 'react-router-dom';
import { NAV } from '../components/AppShell';
import { PageHeader } from '../components/ui';
import { DatabaseIcon, InfoIcon, SettingsIcon, UserIcon } from '../components/icons';

/** On phones: the screens that are not in the bottom tab bar. */
const MorePage: React.FC = () => {
  const items = [
    ...NAV.filter(n => ['/rankings', '/compare', '/data', '/guides', '/photo', '/ask'].includes(n.to)),
    { to: '/profile', label: 'Profile', icon: UserIcon },
    { to: '/your-data', label: 'Your data', icon: DatabaseIcon },
    { to: '/settings', label: 'Settings', icon: SettingsIcon },
    { to: '/about', label: 'About and data sources', icon: InfoIcon },
  ];
  return (
    <>
      <PageHeader title="More" />
      <ul className="panel divide-y divide-line">
        {items.map(i => <li key={i.to}><Link to={i.to} className="flex items-center gap-3 px-4 h-14 font-semibold hover:bg-sunken"><i.icon className="w-5 h-5 text-muted" />{i.label}</Link></li>)}
      </ul>
    </>
  );
};

export default MorePage;
