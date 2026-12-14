import React from 'react';

// One icon set: 24px grid, 1.75 stroke, round caps. Decorative by default (aria-hidden); label the button instead.
type P = { className?: string };
const I = (d: React.ReactNode) => ({ className = 'w-5 h-5' }: P) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);

export const MagnifyingGlassIcon = I(<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>);
export const CloseIcon = I(<path d="M6 6l12 12M18 6 6 18" />);
export const ArrowLeftIcon = I(<path d="M19 12H5m6-6-6 6 6 6" />);
export const GaugeIcon = I(<><path d="M4 18a8 8 0 1 1 16 0" /><path d="m12 18 4-6" /><path d="M8 18h8" /></>);
export const GlobeIcon = I(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.8 2.6 2.8 15.4 0 18M12 3c-2.8 2.6-2.8 15.4 0 18" /></>);
export const SearchListIcon = I(<><circle cx="10" cy="10" r="6" /><path d="m19 19-4.5-4.5" /></>);
export const BookmarkIcon = I(<path d="M7 4h10v16l-5-3.5L7 20z" />);
export const BookmarkFilledIcon = I(<path d="M7 4h10v16l-5-3.5L7 20z" fill="currentColor" />);
export const ArrowUpIcon = I(<path d="M12 19V5m-6 6 6-6 6 6" />);
export const ArrowDownIcon = I(<path d="M12 5v14m-6-6 6 6 6-6" />);
export const EditIcon = I(<><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></>);
export const BellIcon = I(<><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" /><path d="M10 20a2 2 0 0 0 4 0" /></>);
export const ChartIcon = I(<><path d="M4 20V4" /><path d="M4 20h16" /><path d="M8 16v-5M12 16V8M16 16v-3" /></>);
export const CameraIcon = I(<><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>);
export const ChatIcon = I(<path d="M5 5h14v10H10l-5 4z" />);
export const UserIcon = I(<><circle cx="12" cy="8" r="4" /><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>);
export const SettingsIcon = I(<><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></>);
export const InfoIcon = I(<><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>);
export const MenuIcon = I(<path d="M4 7h16M4 12h16M4 17h16" />);
export const SunIcon = I(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>);
export const MoonIcon = I(<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" />);
export const LocateIcon = I(<><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="7.5" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22" /></>);
export const PlusIcon = I(<path d="M12 5v14M5 12h14" />);
export const MinusIcon = I(<path d="M5 12h14" />);
export const ResetIcon = I(<><path d="M4 12a8 8 0 1 0 2.5-5.8" /><path d="M4 4v4h4" /></>);
export const LayersIcon = I(<><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 13 9 5 9-5" /></>);
export const ListIcon = I(<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />);
export const PinIcon = I(<><path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" /><circle cx="12" cy="9" r="2.5" /></>);
export const CrossIcon = I(<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z" />);
export const LeafIcon = I(<><path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14" /><path d="M5 19 13 11" /></>);
export const DownloadIcon = I(<><path d="M12 4v11m-5-5 5 5 5-5" /><path d="M5 20h14" /></>);
export const CheckIcon = I(<path d="m5 12 4.5 4.5L19 7" />);
export const AlertIcon = I(<><path d="M12 4 2.5 20h19z" /><path d="M12 10v4M12 17h.01" /></>);
export const RefreshIcon = I(<><path d="M20 12a8 8 0 1 1-2.3-5.6" /><path d="M20 4v5h-5" /></>);
export const TrashIcon = I(<><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13" /></>);
export const SendIcon = I(<path d="M4 12 20 4l-5 16-3-7z" />);
export const ClockIcon = I(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>);
export const LogOutIcon = I(<><path d="M10 5H5v14h5" /><path d="M14 8l4 4-4 4M18 12H9" /></>);
export const MapIcon = I(<><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z" /><path d="M9 4v14M15 6v14" /></>);
