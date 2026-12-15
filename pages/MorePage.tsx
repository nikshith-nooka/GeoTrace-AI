import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signOut, useSession } from '../services/accounts';
import { NAV } from '../components/AppShell';
import { PageHeader } from '../components/ui';
import { InfoIcon, LogOutIcon, SettingsIcon, UserIcon } from '../components/icons';

/** On phones: the screens that are not in the bottom tab bar. */
const MorePage: React.FC = () => {
  const session = useSession();
  const navigate = useNavigate();
  const items = [
    ...NAV.filter(n => ['/rankings', '/compare', '/data', '/guides', '/photo', '/ask'].includes(n.to)),
    { to: session ? '/profile' : '/signin', label: session ? 'Profile' : 'Sign in', icon: UserIcon },
    { to: '/settings', label: 'Settings', icon: SettingsIcon },
    { to: '/about', label: 'About and data sources', icon: InfoIcon },
  ];
  return (
    <>
      <PageHeader title="More" />
      <ul className="panel divide-y divide-line">
        {items.map(i => <li key={i.to}><Link to={i.to} className="flex items-center gap-3 px-4 h-14 font-semibold hover:bg-sunken"><i.icon className="text-muted" />{i.label}</Link></li>)}
        {session && <li><button onClick={() => { signOut(); navigate('/'); }} className="w-full flex items-center gap-3 px-4 h-14 font-semibold hover:bg-sunken"><LogOutIcon className="text-muted" />Sign out</button></li>}
      </ul>
    </>
  );
};

export default MorePage;
