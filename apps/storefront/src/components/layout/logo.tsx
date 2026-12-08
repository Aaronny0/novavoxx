import { Link } from '@/i18n/navigation';

/**
 * Logo NOVAVOX : lettres tracées à la main (traits épais, légèrement penchés) et bonnet de Noël posé sur le N.
 * Dessiné en SVG pour rester net à toutes les tailles, sans police supplémentaire.
 * Chaque lettre est un tracé : [chemin, décalage horizontal, rotation en degrés].
 */
const LETTERS: Array<[string, number, number]> = [
  ['M5 47 C5.5 34 5.8 20 6.5 7 L29 45 C29.6 32 30.2 18 31 5', 0, -3], // N
  ['M19 6 C30 5.5 35 15 34.5 27 C34 39 27 47 18 46.5 C8 46 3.5 37 4 25.5 C4.5 14 10 6.4 19 6 Z', 37, 2], // O
  ['M3.5 6 C8 19 12.5 33 18 46 C23 33 28 19 33.5 5', 75, -2], // V
  ['M3 46 C8 32 12.5 18 17.5 5 C22.5 18 27.5 32 32 46 M9.5 32.5 C15 31.6 20.5 31.2 26 31.5', 111, 3], // A
  ['M3.5 6 C8 19 12.5 33 18 46 C23 33 28 19 33.5 5', 148, -3], // V
  ['M19 6 C30 5.5 35 15 34.5 27 C34 39 27 47 18 46.5 C8 46 3.5 37 4 25.5 C4.5 14 10 6.4 19 6 Z', 184, -2], // O
  ['M4 6 C13 19 22 32 31.5 46 M31.5 6 C22 19 13 32 4 46', 222, 3], // X
];

export function Logo({ inverted = false, className = '' }: { inverted?: boolean; className?: string }) {
  const ink = inverted ? 'var(--color-white)' : 'var(--color-navy)';
  return (
    <Link href="/" aria-label="NOVAVOX" className={`group flex min-h-11 w-fit shrink-0 items-center ${className}`}>
      <svg viewBox="-6 -20 268 72" aria-hidden className="h-8 w-auto overflow-visible sm:h-9 lg:h-10">
        <g fill="none" stroke={ink} strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round">
          {LETTERS.map(([d, x, r], i) => (
            <path key={i} d={d} transform={`translate(${x} 0) rotate(${r} 18 26)`} />
          ))}
        </g>
        {/* Bonnet de Noël sur le N : se balance légèrement au survol. */}
        <g className="origin-[18px_6px] transition-transform duration-500 group-hover:-rotate-6" transform="rotate(-14 18 6)">
          <path d="M-2 4 C2 -8 12 -17 26 -16 C33 -15.5 40 -11 44 -3 C38 -7 33 -6 31 -2 C29 2 33 5 37 4 L36 6 C24 3 10 3 -2 4 Z" fill="var(--color-holly)" />
          <path d="M-4 3.5 C10 0.5 26 0.5 40 4.5 C40.5 7 40 9.5 39 11.5 C25 8 10 8 -3.5 11 C-5 8.5 -5 6 -4 3.5 Z" fill="var(--color-white)" stroke={inverted ? 'transparent' : 'var(--color-line-strong)'} strokeWidth="1.2" />
          <circle cx="45" cy="-2" r="6" fill="var(--color-white)" stroke={inverted ? 'transparent' : 'var(--color-line-strong)'} strokeWidth="1.2" />
        </g>
      </svg>
    </Link>
  );
}
