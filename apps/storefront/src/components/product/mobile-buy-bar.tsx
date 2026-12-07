'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { useReservedSpace } from '@/hooks/use-reserved-space';

/**
 * Barre d'achat en bas d'écran (mobile et tablette) : affichée seulement quand le bouton « Ajouter au panier »
 * de la fiche n'est pas visible. La page réserve sa hauteur, elle ne masque donc rien.
 */
export function MobileBuyBar({ anchor, price, label, disabled, onAdd }: { anchor: Element | null; price: ReactNode; label: string; disabled: boolean; onAdd: () => void }) {
  const [anchorVisible, setAnchorVisible] = useState(true);
  const ref = useReservedSpace('buybar');
  useEffect(() => {
    if (!anchor) return;
    const observer = new IntersectionObserver(([entry]) => setAnchorVisible(!!entry?.isIntersecting));
    observer.observe(anchor);
    return () => observer.disconnect();
  }, [anchor]);

  if (anchorVisible) return null;
  return (
    <div ref={ref} className="fixed inset-x-0 bottom-0 z-40 flex animate-fade-up items-center gap-3 border-t border-line bg-white px-4 py-2.5 shadow-pop lg:hidden">
      <div className="min-w-0 flex-1 leading-tight">{price}</div>
      <button type="button" disabled={disabled} onClick={onAdd} className="btn-primary shrink-0">
        {label}
      </button>
    </div>
  );
}
