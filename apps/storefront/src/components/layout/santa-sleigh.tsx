'use client';
import { useEffect, useId, useState } from 'react';

const EVERY_MS = 60_000; // un passage par minute
const FIRST_MS = 4_000; // premier passage peu après l'arrivée sur la page
const DURATION_MS = 11_000; // durée de la traversée

/**
 * Le Père Noël traverse l'en-tête de droite à gauche, tiré par trois rennes au galop
 * (Rudolph en tête, nez lumineux), en laissant une traînée d'étincelles. Une fois par minute.
 * Décoratif : ne capte aucun clic, invisible pour les lecteurs d'écran,
 * et absent si le visiteur a demandé moins d'animations.
 */
export function SantaSleigh() {
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const start = () => { if (!document.hidden) setRun((n) => n + 1); };
    const first = setTimeout(start, FIRST_MS);
    const every = setInterval(start, EVERY_MS);
    return () => { clearTimeout(first); clearInterval(every); };
  }, []);
  useEffect(() => {
    if (!run) return;
    const end = setTimeout(() => setRun(0), DURATION_MS + 200);
    return () => clearTimeout(end);
  }, [run]);
  if (!run) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-[5] overflow-hidden">
      <div key={run} className="santa-flight absolute top-0 h-14 sm:h-16 lg:h-[74px]" style={{ animationDuration: `${DURATION_MS}ms` }}>
        <div className="santa-arc h-full">
          <Scene />
        </div>
      </div>
    </div>
  );
}

const FUR = '#8a5a2e';
const FUR_DARK = '#6a421f';
const BELLY = '#cf9a62';
const ANTLER = '#5b3a1c';
const GOLD = '#f2c14e';
const GOLD_DARK = '#c8912a';
const RED = '#d32f2f';

/** Une patte : cuisse qui pivote à la hanche, canon qui plie au genou, sabot. */
function Leg({ x, y, kind, far, delay }: { x: number; y: number; kind: 'front' | 'back'; far?: boolean; delay: number }) {
  const color = far ? FUR_DARK : FUR;
  const style = { animationDelay: `${delay}s`, transformOrigin: '0 0' };
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={`santa-${kind}-upper`} style={style}>
        <path d={kind === 'front' ? 'M0 0 L0.6 7.5' : 'M0 0 L2.4 7'} stroke={color} strokeWidth={kind === 'front' ? 3.4 : 4.2} strokeLinecap="round" />
        <g transform={kind === 'front' ? 'translate(0.6 7.5)' : 'translate(2.4 7)'}>
          <g className={`santa-${kind}-lower`} style={style}>
            <path d="M0 0 L-0.4 7.2" stroke={color} strokeWidth="2.3" strokeLinecap="round" />
            <path d="M-1.8 7.6 L1.6 7.6" stroke="#2a1a0e" strokeWidth="2.4" strokeLinecap="round" />
          </g>
        </g>
      </g>
    </g>
  );
}

function Reindeer({ x, y, phase, rudolph, glowId }: { x: number; y: number; phase: number; rudolph?: boolean; glowId: string }) {
  const d = (k: number) => -(phase + k);
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="santa-bob" style={{ animationDelay: `${d(0)}s` }}>
        {/* pattes du côté opposé, plus sombres, derrière le corps */}
        <Leg x={39} y={22} kind="front" far delay={d(0.07)} />
        <Leg x={12} y={21} kind="back" far delay={d(0.29)} />
        {/* queue */}
        <path d="M6 15 C2 13 1 16 3 18 C4 19 6 18 7 17 Z" fill="#f4ede2" />
        {/* corps */}
        <path d="M6 17 C6 10 14 8 24 9 C33 9 41 8 45 12 C48 16 47 24 40 26.5 C32 29 17 28.5 10 26 C6.5 24.5 5.5 21 6 17 Z" fill={FUR} />
        <path d="M13 25 C21 28.5 33 28.5 40 25.5 C35 29.5 19 30 13 25 Z" fill={BELLY} />
        {/* cou et tête */}
        <path d="M38 13 C42 9 45 4 48 1 L54.5 4.5 C51.5 9 48.5 15 45 20 Z" fill={FUR} />
        <path d="M47.5 0 C51 -3.5 58 -3 61.5 0.6 C64.5 2.6 65 5.8 62 7 C58.8 8.2 55 7.3 52 6.3 C49.5 5.4 46.6 3.4 47.5 0 Z" fill="#94622f" />
        <path d="M56 5.8 C58.6 6.8 61 6.9 62.6 6.2" stroke={BELLY} strokeWidth="1.6" strokeLinecap="round" fill="none" />
        <path d="M49 -0.6 L44.8 -3.6 L49.8 -2.2 Z" fill={FUR_DARK} />
        <circle cx="54.6" cy="0.8" r="1" fill="#1a1109" />
        {/* bois */}
        <path d="M50.5 -2 C49.5 -7 47 -10 43.5 -12 M48.8 -6.6 L44.6 -7.6 M47.4 -9.4 L48 -13.6 M53.5 -2.4 C54.5 -7.4 57 -10.4 60.5 -12.2 M55.6 -7 L59.8 -6.8 M57.6 -9.6 L56.8 -13.8" stroke={ANTLER} strokeWidth="1.7" strokeLinecap="round" fill="none" />
        {/* nez */}
        {rudolph ? (
          <>
            <circle cx="63.6" cy="4.2" r="5.5" fill="#ff3b3b" opacity="0.35" filter={`url(#${glowId})`} className="santa-nose" />
            <circle cx="63.6" cy="4.2" r="2.1" fill="#ff2a2a" />
            <circle cx="63" cy="3.5" r="0.6" fill="#ffd0d0" />
          </>
        ) : (
          <circle cx="63.4" cy="4.2" r="1.5" fill="#3a2415" />
        )}
        {/* harnais : collier à grelots et sangle */}
        <path d="M40.5 11.5 C44 13.5 45.5 17.5 44.6 21" stroke={RED} strokeWidth="3" strokeLinecap="round" fill="none" />
        <circle cx="43.6" cy="15" r="1.5" fill={GOLD} stroke={GOLD_DARK} strokeWidth="0.4" />
        <circle cx="44.6" cy="18.6" r="1.5" fill={GOLD} stroke={GOLD_DARK} strokeWidth="0.4" />
        <rect x="22" y="8.6" width="4.6" height="19" rx="1.4" fill={RED} />
        <rect x="22.6" y="16" width="3.4" height="3.4" rx="0.6" fill="none" stroke={GOLD} strokeWidth="0.9" />
        {/* pattes du côté visible, devant le corps */}
        <Leg x={41} y={22.5} kind="front" delay={d(0)} />
        <Leg x={14} y={21.5} kind="back" delay={d(0.22)} />
      </g>
    </g>
  );
}

function Sparkle({ x, y, s, delay }: { x: number; y: number; s: number; delay: number }) {
  return (
    <path
      className="santa-twinkle"
      style={{ animationDelay: `${delay}s`, transformOrigin: `${x}px ${y}px` }}
      d={`M${x} ${y - s} Q${x + s * 0.18} ${y - s * 0.18} ${x + s} ${y} Q${x + s * 0.18} ${y + s * 0.18} ${x} ${y + s} Q${x - s * 0.18} ${y + s * 0.18} ${x - s} ${y} Q${x - s * 0.18} ${y - s * 0.18} ${x} ${y - s} Z`}
      fill="#ffe7a3"
    />
  );
}

const DUST: Array<[number, number, number, number]> = [
  [-12, 52, 1.6, 0], [-24, 44, 1.1, 0.3], [-34, 56, 1.3, 0.6], [-46, 40, 0.9, 0.15], [-58, 50, 1.2, 0.45],
  [-72, 36, 0.8, 0.75], [-84, 46, 1, 0.2], [-98, 30, 0.7, 0.5], [-110, 42, 0.8, 0.9], [-124, 26, 0.6, 0.35],
];
const STARS: Array<[number, number, number, number]> = [
  [-18, 38, 4.2, 0], [-40, 28, 5.2, 0.4], [-62, 44, 3.4, 0.8], [-86, 22, 4.6, 0.25], [-112, 34, 3.2, 0.6],
];

function Scene() {
  const uid = useId().replace(/:/g, '');
  const glow = `santa-glow-${uid}`;
  const coat = `santa-coat-${uid}`;
  const body = `santa-body-${uid}`;
  return (
    // Dessiné tourné vers la droite, puis retourné : l'attelage file vers la gauche.
    <svg viewBox="-130 -22 495 100" className="h-full w-auto -scale-x-100 overflow-visible drop-shadow-[0_0_6px_rgba(255,196,90,0.35)]">
      <defs>
        <filter id={glow} x="-200%" y="-200%" width="500%" height="500%">
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
        <linearGradient id={body} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e53935" />
          <stop offset="1" stopColor="#a31515" />
        </linearGradient>
        <linearGradient id={coat} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e23b3b" />
          <stop offset="1" stopColor="#b71c1c" />
        </linearGradient>
      </defs>

      {/* traînée d'étincelles */}
      <path d="M-128 30 C-90 40 -50 58 4 60" stroke="#ffd36b" strokeWidth="1.2" strokeDasharray="1 6" strokeLinecap="round" fill="none" opacity="0.55" className="santa-dust-line" />
      {DUST.map(([x, y, r, delay], k) => <circle key={`d${k}`} cx={x} cy={y} r={r} fill="#ffe08a" className="santa-twinkle" style={{ animationDelay: `${delay}s`, transformOrigin: `${x}px ${y}px` }} />)}
      {STARS.map(([x, y, s, delay], k) => <Sparkle key={`s${k}`} x={x} y={y} s={s} delay={delay} />)}

      {/* rênes dorées */}
      <path d="M118 32 C150 30 168 31 186 33 C214 30 232 29 248 30 C272 26 290 26 306 26" stroke={GOLD} strokeWidth="1.1" fill="none" />
      <path d="M118 36 C150 36 170 37 188 36" stroke={GOLD_DARK} strokeWidth="0.9" fill="none" />

      {/* rennes : Rudolph en tête */}
      <Reindeer x={148} y={20} phase={0.16} glowId={glow} />
      <Reindeer x={210} y={17} phase={0.31} glowId={glow} />
      <Reindeer x={272} y={14} phase={0} rudolph glowId={glow} />

      <g className="santa-sway">
        {/* patins dorés à volute */}
        <path d="M4 68 L104 68 C114 68 120 64 122 58 C124 53 129 52 130 56 C131 59 127 61 125 59" stroke={GOLD} strokeWidth="3" strokeLinecap="round" fill="none" />
        <path d="M30 58 L28 68 M92 58 L94 68" stroke={GOLD_DARK} strokeWidth="2.4" strokeLinecap="round" />
        {/* hotte et cadeaux */}
        <path d="M14 36 C10 24 18 12 30 12 C40 12 46 22 44 36 Z" fill="#2e7d32" />
        <path d="M22 14 C26 9 33 9 36 13" stroke="#1b5e20" strokeWidth="2" fill="none" />
        <rect x="16" y="6" width="11" height="10" rx="1.2" fill="#1e88e5" /><path d="M21.5 6 V16 M16 11 H27" stroke={GOLD} strokeWidth="1.4" />
        <rect x="28" y="2" width="10" height="11" rx="1.2" fill={RED} /><path d="M33 2 V13 M28 7.5 H38" stroke={GOLD} strokeWidth="1.4" />
        <path d="M33 2 C31 -1 29 0 30.5 2 M33 2 C35 -1 37 0 35.5 2" stroke={GOLD} strokeWidth="1" fill="none" />
        {/* traîneau */}
        <path d="M8 30 C4 30 3 35 5 40 L14 54 C16 58 20 59 26 59 L98 59 C108 59 114 54 116 46 L119 34 C120 30 123 28 127 28 C123 24 116 25 114 30 L111 38 L44 38 L40 30 Z" fill={`url(#${body})`} stroke={GOLD} strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M14 47 C40 50 80 50 108 46" stroke={GOLD} strokeWidth="1" fill="none" opacity="0.8" />
        <path d="M60 52 C64 48 70 48 72 52 C70 50 66 50 64 53 Z" fill={GOLD} opacity="0.9" />
        {/* Père Noël */}
        <path d="M50 38 C48 26 54 18 64 18 C74 18 80 26 78 38 Z" fill={`url(#${coat})`} />
        <path d="M63 18 V38" stroke="#f5f5f5" strokeWidth="2.6" />
        <path d="M50 31 H78" stroke="#1a1a1a" strokeWidth="2.6" />
        <rect x="61" y="29.4" width="4.6" height="3.4" rx="0.6" fill="none" stroke={GOLD} strokeWidth="1" />
        <circle cx="64" cy="12" r="5.6" fill="#f3c9a8" />
        <circle cx="67.6" cy="12.8" r="1.1" fill="#ef9a9a" />
        <circle cx="65.6" cy="10.6" r="0.75" fill="#1a1109" />
        <path d="M58.4 12.4 C58.4 21 70 23 70.4 13.4 C67.6 16 61.4 16 58.4 12.4 Z" fill="#fafafa" />
        <path d="M58 9.4 C58 3 63 -0.4 68 1 C72 2 74.6 5 75.8 8.4 L71.6 7.4 C67.6 6.6 62 7.4 58 9.4 Z" fill={`url(#${coat})`} />
        <path d="M68 1.4 C64 -3 58 -2 55 2" stroke="#c62828" strokeWidth="4" strokeLinecap="round" fill="none" />
        <circle cx="54.6" cy="2.6" r="2.4" fill="#fafafa" />
        <path d="M57.6 9.6 C62 7.6 68.4 7.4 72.6 8.6" stroke="#fafafa" strokeWidth="2.8" strokeLinecap="round" fill="none" />
        {/* bras tenant les rênes */}
        <path d="M72 24 C80 24 88 26 96 30" stroke="#c62828" strokeWidth="4" strokeLinecap="round" fill="none" />
        <circle cx="97.4" cy="30.6" r="2.2" fill="#1a1a1a" />
        <path d="M98 31 C106 32 112 32 118 32" stroke={GOLD} strokeWidth="1.1" fill="none" />
      </g>
    </svg>
  );
}
