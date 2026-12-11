import type { SVGProps } from 'react';

/** Icônes linéaires 24px, trait 1.6 — décoratives par défaut (aria-hidden). */
type P = SVGProps<SVGSVGElement> & { size?: number };

function Base({ size = 20, children, ...rest }: P & { children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false" {...rest}>
      {children}
    </svg>
  );
}

export const SearchIcon = (p: P) => (<Base {...p}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></Base>);
export const UserIcon = (p: P) => (<Base {...p}><circle cx="12" cy="8" r="3.6" /><path d="M4.5 20c1.3-3.6 4.2-5.3 7.5-5.3s6.2 1.7 7.5 5.3" /></Base>);
export const HeartIcon = ({ filled, ...p }: P & { filled?: boolean }) => (<Base {...p} fill={filled ? 'currentColor' : 'none'}><path d="M12 20s-7.5-4.4-7.5-10.1A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.6C19.5 15.6 12 20 12 20Z" /></Base>);
export const CartIcon = (p: P) => (<Base {...p}><path d="M2.5 4h2.2l2.1 10.4a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.2L19.8 7H6" /><circle cx="9.5" cy="19.5" r="1.4" /><circle cx="16.5" cy="19.5" r="1.4" /></Base>);
export const BagIcon = (p: P) => (<Base {...p}><path d="M5 8h14l-1.1 11.2a1 1 0 0 1-1 .8H7.1a1 1 0 0 1-1-.8Z" /><path d="M9 10V7a3 3 0 0 1 6 0v3" /></Base>);
export const MenuIcon = (p: P) => (<Base {...p}><path d="M4 7h16M4 12h16M4 17h16" /></Base>);
export const CloseIcon = (p: P) => (<Base {...p}><path d="m6 6 12 12M18 6 6 18" /></Base>);
export const ChevronDown = (p: P) => (<Base {...p}><path d="m6 9 6 6 6-6" /></Base>);
export const ChevronRight = (p: P) => (<Base {...p}><path d="m9 6 6 6-6 6" /></Base>);
export const ChevronLeft = (p: P) => (<Base {...p}><path d="m15 6-6 6 6 6" /></Base>);
export const GlobeIcon = (p: P) => (<Base {...p}><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.4 2.5 3.5 5.3 3.5 8.5s-1.1 6-3.5 8.5c-2.4-2.5-3.5-5.3-3.5-8.5S9.6 6 12 3.5Z" /></Base>);
export const StarIcon = ({ filled, ...p }: P & { filled?: boolean }) => (<Base {...p} fill={filled ? 'currentColor' : 'none'}><path d="m12 4 2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.6-4.8 2.6.9-5.4L4.2 9.7l5.4-.8Z" /></Base>);
export const TruckIcon = (p: P) => (<Base {...p}><path d="M3 7h11v9H3zM14 10h3.5l3 3v3H14" /><circle cx="7" cy="17.5" r="1.6" /><circle cx="17" cy="17.5" r="1.6" /></Base>);
export const ShieldIcon = (p: P) => (<Base {...p}><path d="M12 3.5 5 6v5.5c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6Z" /><path d="m9 12 2 2 4-4" /></Base>);
export const ReturnIcon = (p: P) => (<Base {...p}><path d="M9 8H5V4" /><path d="M5.6 8A7.5 7.5 0 1 1 4.5 13" /></Base>);
export const ChatIcon = (p: P) => (<Base {...p}><path d="M5 18.5V6.5A1.5 1.5 0 0 1 6.5 5h11A1.5 1.5 0 0 1 19 6.5v8a1.5 1.5 0 0 1-1.5 1.5H8Z" /></Base>);
export const ShareIcon = (p: P) => (<Base {...p}><path d="M12 15V4M8 7.5 12 3.5l4 4M7 11H5.5v9h13v-9H17" /></Base>);
export const CompareIcon = (p: P) => (<Base {...p}><path d="M8 4v16M16 4v16M4 8h8M12 16h8" /></Base>);
export const MailIcon = (p: P) => (<Base {...p}><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="m4.5 7 7.5 6 7.5-6" /></Base>);
export const LockIcon = (p: P) => (<Base {...p}><rect x="5" y="10.5" width="14" height="9.5" rx="2" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></Base>);
export const CheckIcon =(p: P) => (<Base {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></Base>);
export const MinusIcon = (p: P) => (<Base {...p}><path d="M6 12h12" /></Base>);
export const PlusIcon = (p: P) => (<Base {...p}><path d="M12 6v12M6 12h12" /></Base>);
export const CardIcon = (p: P) => (<Base {...p}><rect x="3" y="5.5" width="18" height="13" rx="2" /><path d="M3 10h18M7 15h3" /></Base>);
export const TrashIcon = (p: P) => (<Base {...p}><path d="M5 7h14M10 7V5h4v2M7 7l.8 12h8.4L17 7" /></Base>);
export const ExpandIcon = (p: P) => (<Base {...p}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></Base>);
export const FilterIcon = (p: P) => (<Base {...p}><path d="M4 6h16M7 12h10M10 18h4" /></Base>);
export const SnowflakeIcon = (p: P) => (<Base {...p}><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5" /></Base>);
export const PauseIcon = (p: P) => (<Base {...p}><path d="M9 6v12M15 6v12" /></Base>);
export const PlayIcon = (p: P) => (<Base {...p}><path d="M8 5.5v13l10-6.5Z" /></Base>);
export const EyeIcon = (p: P) => (<Base {...p}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="3" /></Base>);
export const EyeOffIcon = (p: P) => (<Base {...p}><path d="M10 5.7A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.6 3.4M6.3 6.9A16.4 16.4 0 0 0 2.5 12S6 18.5 12 18.5a9.3 9.3 0 0 0 4.6-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2M3.5 3.5l17 17" /></Base>);
