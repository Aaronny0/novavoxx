'use client';
import { useEffect, useRef } from 'react';

/**
 * Neige qui tombe sur toute la boutique (saison d'hiver). Purement décorative :
 * ne capte aucun clic, s'arrête si l'onglet est masqué et n'est pas affichée si le visiteur a demandé moins d'animations.
 * Flocons blancs bordés de bleu glacier pour rester visibles sur fond clair comme sur fond sombre.
 */
export function Snowfall() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0, h = 0, raf = 0;
    type Flake = { x: number; y: number; r: number; vy: number; sway: number; phase: number };
    let flakes: Flake[] = [];
    const make = (top = false): Flake => ({ x: Math.random() * w, y: top ? -10 : Math.random() * h, r: 1.2 + Math.random() * 2.6, vy: 0.35 + Math.random() * 0.9, sway: 0.3 + Math.random() * 0.8, phase: Math.random() * Math.PI * 2 });
    const resize = () => {
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const target = Math.round(Math.min(110, (w * h) / 14000));
      flakes = Array.from({ length: target }, () => make());
    };
    const tick = () => {
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.phase += 0.01;
        f.y += f.vy;
        f.x += Math.sin(f.phase) * f.sway * 0.5;
        if (f.y > h + 10) Object.assign(f, make(true));
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.strokeStyle = 'rgba(122,178,214,0.55)';
        ctx.lineWidth = 1;
        ctx.fill();
        ctx.stroke();
      }
      raf = requestAnimationFrame(tick);
    };
    const onVisibility = () => { cancelAnimationFrame(raf); if (!document.hidden) raf = requestAnimationFrame(tick); };
    resize();
    raf = requestAnimationFrame(tick);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', onVisibility); };
  }, []);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[45] h-full w-full print:hidden" />;
}
