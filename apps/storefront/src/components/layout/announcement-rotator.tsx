'use client';
import { useEffect, useState } from 'react';

/** Une annonce à la fois, rotation lente mise en pause au survol / focus (contenu administrable). */
export function AnnouncementRotator({ items }: { items: Array<{ id: string; text: string; href: string | null }> }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (items.length < 2 || paused) return;
    const id = setInterval(() => setI((x) => (x + 1) % items.length), 6000);
    return () => clearInterval(id);
  }, [items.length, paused]);
  const a = items[i]!;
  return (
    <div className="bg-navy text-[13px] text-white/90" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="container-page flex min-h-9 items-center justify-center py-1.5 text-center">
        <p key={a.id} className="line-clamp-2 animate-fade-up text-xs leading-snug sm:text-[13px]">
          {a.href ? (
            <a href={a.href} className="underline decoration-white/30 underline-offset-4 hover:decoration-white">
              {a.text}
            </a>
          ) : (
            a.text
          )}
        </p>
      </div>
    </div>
  );
}
