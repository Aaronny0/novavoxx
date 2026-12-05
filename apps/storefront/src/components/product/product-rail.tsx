import type { ProductCardView } from '@novavox/shared';
import { ProductCard } from './product-card';

/** Colonnes par palier ; les classes sont écrites en entier pour que Tailwind les détecte. */
const BREAKPOINTS = [
  { cols: 2, show: 'flex', hide: 'hidden' },
  { cols: 3, show: 'sm:flex', hide: 'sm:hidden' },
  { cols: 4, show: 'lg:flex', hide: 'lg:hidden' },
  { cols: 6, show: 'xl:flex', hide: 'xl:hidden' },
] as const;

/** Nombre de cartes affichées pour `cols` colonnes : au plus 2 lignes, seulement des lignes complètes. */
function shownCount(total: number, cols: number) {
  if (total <= cols) return total;
  return Math.min(2, Math.floor(total / cols)) * cols;
}

/**
 * Grille de deux lignes, sans défilement : 2 × 2 (mobile), 2 × 3, 2 × 4 puis 2 × 6 (grand écran).
 * Les produits en trop pour la largeur courante sont masqués, pour ne jamais laisser de ligne incomplète.
 */
export function ProductRail({ products }: { products: ProductCardView[] }) {
  const items = products.slice(0, 12);
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-6">
      {items.map((p, i) => (
        <li key={p.id} className={`${BREAKPOINTS.map((b) => (i < shownCount(items.length, b.cols) ? b.show : b.hide)).join(' ')} [&>article]:w-full`}>
          <ProductCard product={p} />
        </li>
      ))}
    </ul>
  );
}
