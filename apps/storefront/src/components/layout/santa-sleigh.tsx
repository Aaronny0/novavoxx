'use client';
import { useEffect, useState } from 'react';

const EVERY_MS = 60_000; // un passage par minute
const FIRST_MS = 4_000; // premier passage peu après l'arrivée sur la page
const DURATION_MS = 9_000; // durée de la traversée

/**
 * Le Père Noël traverse l'en-tête en traîneau, tiré par deux rennes, une fois par minute.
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
      <div key={run} className="santa-flight absolute top-1 h-12 sm:top-2 sm:h-14 lg:h-16" style={{ animationDuration: `${DURATION_MS}ms` }}>
        <Sleigh />
      </div>
    </div>
  );
}

function Reindeer({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 0)`}>
      {/* bois */}
      <path d="M33 8 C31 3 28 2 26 1 M31 6 C33 3 35 2 37 2 M35 9 C37 5 40 4 42 4" stroke="#7a4a24" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      {/* tête et cou */}
      <path d="M30 10 C34 8 38 9 39 12 C40 14 38 15 36 14.5 L33 14 C32 17 30 19 27 20 Z" fill="#9a5b2e" />
      <circle cx="39.6" cy="12.6" r="1.5" fill="#d62f3a" />
      {/* corps */}
      <ellipse cx="18" cy="22" rx="12" ry="6" fill="#9a5b2e" />
      <path d="M6 20 C3 18 2 16 3 15" stroke="#9a5b2e" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      {/* pattes en course */}
      <g stroke="#7a4a24" strokeWidth="2.2" strokeLinecap="round" className="santa-legs">
        <path d="M10 26 L5 33" /><path d="M14 27 L13 34" /><path d="M24 26 L30 32" /><path d="M27 25 L33 29" />
      </g>
      <rect x="13" y="17.5" width="11" height="2.4" rx="1.2" fill="#c7a66a" />
    </g>
  );
}

function Sleigh() {
  return (
    <svg viewBox="0 0 230 44" className="h-full w-auto overflow-visible">
      {/* rênes */}
      <path d="M92 22 C110 20 120 21 140 23" stroke="#c7a66a" strokeWidth="1.2" fill="none" />
      <path d="M52 20 C70 18 80 19 98 21" stroke="#c7a66a" strokeWidth="1.2" fill="none" />
      <g transform="translate(140 0)"><Reindeer x={0} /></g>
      <g transform="translate(96 2)"><Reindeer x={0} /></g>
      {/* traîneau */}
      <path d="M8 34 C14 40 46 40 60 34" stroke="#c7a66a" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M12 34 L14 37 M50 34 L50 37" stroke="#c7a66a" strokeWidth="2" />
      <path d="M6 18 C6 14 9 13 12 15 L18 24 L52 24 C58 24 60 28 58 32 L14 33 C9 33 6 28 6 18 Z" fill="#d62f3a" />
      <path d="M14 33 L58 32" stroke="#a81f2a" strokeWidth="1.5" />
      {/* hotte de cadeaux */}
      <rect x="10" y="9" width="10" height="10" rx="1.5" fill="#263b55" /><path d="M15 9 V19 M10 14 H20" stroke="#c7a66a" strokeWidth="1.4" />
      <rect x="19" y="13" width="8" height="8" rx="1.5" fill="#a9ddf5" /><path d="M23 13 V21" stroke="#d62f3a" strokeWidth="1.4" />
      {/* Père Noël */}
      <path d="M30 24 C29 16 33 11 39 11 C45 11 48 16 47 24 Z" fill="#d62f3a" />
      <circle cx="40" cy="8" r="4.6" fill="#f3c9a8" />
      <path d="M35.5 9 C36 15 44 15 44.6 9 C43 11.5 37 11.5 35.5 9 Z" fill="#ffffff" />
      <path d="M35 6.5 C35.5 1 41 -1.5 46 1.5 C48 3 49.5 5 50.5 7.5 L47 6 C44 4.6 39 4.8 35 6.5 Z" fill="#d62f3a" />
      <path d="M34.6 6.8 C38.5 5 43.5 5 46.8 6.6" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <circle cx="51" cy="8" r="2" fill="#ffffff" />
      <path d="M46 17 C52 17 56 18 60 21" stroke="#d62f3a" strokeWidth="3" strokeLinecap="round" fill="none" />
      <circle cx="60.5" cy="21" r="1.8" fill="#121212" />
      <path d="M30 20 H47" stroke="#121212" strokeWidth="2" />
    </svg>
  );
}
