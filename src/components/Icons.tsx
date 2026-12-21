import type { SVGProps } from 'react';

const base = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', viewBox: '0 0 24 24', 'aria-hidden': true } as const;
type P = SVGProps<SVGSVGElement>;

export const IconOverview = (p: P) => (<svg {...base} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2" /></svg>);
export const IconTides = (p: P) => (<svg {...base} {...p}><path d="M2 13c2.5 0 2.5-5 5-5s2.5 8 5 8 2.5-8 5-8 2.5 5 5 5" /><path d="M2 20h20" /></svg>);
export const IconPlanner = (p: P) => (<svg {...base} {...p}><rect x="3.5" y="5" width="17" height="15" rx="1" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="M7.5 15.5c1.2 0 1.2-1.5 2.4-1.5s1.2 1.5 2.4 1.5 1.2-1.5 2.4-1.5 1.2 1.5 2.4 1.5" /></svg>);
export const IconMarine = (p: P) => (<svg {...base} {...p}><path d="M3 8h10a3 3 0 1 0-3-3" /><path d="M3 12h15a3 3 0 1 1-3 3" /><path d="M3 16h6" /></svg>);
export const IconLocations = (p: P) => (<svg {...base} {...p}><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" /><circle cx="12" cy="10" r="2.3" /></svg>);
export const IconBell = (p: P) => (<svg {...base} {...p}><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15Z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></svg>);
export const IconSettings = (p: P) => (<svg {...base} {...p}><circle cx="12" cy="12" r="3" /><path d="M12 2.5v3M12 18.5v3M4.2 6.5l2.6 1.5M17.2 16l2.6 1.5M4.2 17.5 6.8 16M17.2 8l2.6-1.5" /></svg>);
export const IconStar = ({ filled, ...p }: P & { filled?: boolean }) => (<svg {...base} {...p} fill={filled ? 'currentColor' : 'none'}><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9Z" /></svg>);
export const IconClose = (p: P) => (<svg {...base} {...p}><path d="M6 6l12 12M18 6 6 18" /></svg>);
export const IconArrowUp = (p: P) => (<svg {...base} {...p}><path d="M12 19V5M6 11l6-6 6 6" /></svg>);
export const IconArrowDown = (p: P) => (<svg {...base} {...p}><path d="M12 5v14M6 13l6 6 6-6" /></svg>);
export const IconChevronLeft = (p: P) => (<svg {...base} {...p}><path d="m15 5-7 7 7 7" /></svg>);
export const IconChevronRight = (p: P) => (<svg {...base} {...p}><path d="m9 5 7 7-7 7" /></svg>);
export const IconAlert = (p: P) => (<svg {...base} {...p}><path d="M12 3.5 2.5 20h19Z" /><path d="M12 10v4.5M12 17.2v.3" /></svg>);
export const IconTarget = (p: P) => (<svg {...base} {...p}><circle cx="12" cy="12" r="7" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></svg>);
export const IconSearch = (p: P) => (<svg {...base} {...p}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>);
export const IconRefresh = (p: P) => (<svg {...base} {...p}><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></svg>);
export const IconBook = (p: P) => (<svg {...base} {...p}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5Z" /><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" /><path d="M8.5 7.5h7M8.5 11h5" /></svg>);
export const IconCalendar = (p: P) => (<svg {...base} {...p}><rect x="3.5" y="5" width="17" height="15" rx="1" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>);
export const IconTurn = (p: P) => (<svg {...base} {...p}><path d="M4 8c3 0 4 8 8 8s5-8 8-8" /><path d="m17 6 3 2-2 3" /></svg>);
export const IconWindArrow = ({ deg = 0, ...p }: P & { deg?: number }) => (
  // Points the direction the wind/waves travel towards (meteorological "from" + 180°).
  <svg {...base} {...p} style={{ transform: `rotate(${deg + 180}deg)` }}><path d="M12 4v16M7 9l5-5 5 5" /></svg>
);

export function BrandMark(p: P) {
  return (
    <svg viewBox="0 0 40 40" aria-label="Luxury Marine" role="img" {...p}>
      <circle cx="20" cy="20" r="18.5" fill="none" stroke="#C98612" strokeWidth="1" />
      <path d="M6 22c3.5 0 3.5-6 7-6s3.5 9 7 9 3.5-9 7-9 3.5 6 7 6" fill="none" stroke="#2563B8" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="20" cy="25" r="1.8" fill="#C98612" />
    </svg>
  );
}
