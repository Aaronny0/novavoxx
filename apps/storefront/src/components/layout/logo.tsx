import { Link } from '@/i18n/navigation';

export function Logo({ inverted = false }: { inverted?: boolean }) {
  return (
    <Link href="/" className={`group flex min-h-11 w-fit shrink-0 items-center gap-1.5 font-display text-[15px] font-bold tracking-[0.14em] min-[375px]:text-[17px] min-[375px]:tracking-[0.2em] sm:gap-2 sm:text-[19px] sm:tracking-[0.28em] lg:max-xl:tracking-[0.18em] ${inverted ? 'text-white' : 'text-navy'}`} aria-label="NOVAVOX">
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden className="text-gold transition-transform duration-300 group-hover:rotate-30">
        <path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="12" cy="12" r="2.2" fill="currentColor" />
      </svg>
      NOVAVOX
    </Link>
  );
}
