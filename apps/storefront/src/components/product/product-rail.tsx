import type { ProductCardView } from '@novavox/shared';
import { ProductCard } from './product-card';
import { PRODUCT_BREAKPOINTS, PRODUCT_GRID } from './grid';

/** Nombre de cartes affichées pour `cols` colonnes : au plus 2 lignes, seulement des lignes complètes. */
function shownCount(total: number, cols: number) {
  if (total <= cols) return total;
  return Math.min(2, Math.floor(total / cols)) * cols;
}

/**
 * Grille de deux lignes, sans défilement : de 2 × 2 (mobile) à 2 × 6 (grand écran), selon la largeur disponible.
 * Les produits en trop pour la largeur courante sont masqués, pour ne jamais laisser de ligne incomplète.
 */
export function ProductRail({ products }: { products: ProductCardView[] }) {
  const items = products.slice(0, 12);
  return (
    <div className="@container">
      <ul className={PRODUCT_GRID}>
        {items.map((p, i) => (
          <li key={p.id} className={`${PRODUCT_BREAKPOINTS.map((b) => (i < shownCount(items.length, b.cols) ? b.show : b.hide)).join(' ')} min-w-0 [&>article]:w-full`}>
            <ProductCard product={p} />
          </li>
        ))}
      </ul>
    </div>
  );
}
