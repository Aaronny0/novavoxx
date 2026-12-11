import type { ProductCardView } from '@novavox/shared';
import { ProductCard } from './product-card';
import { PRODUCT_BREAKPOINTS, PRODUCT_GRID } from './grid';

/** Nombre de cartes affichées pour `cols` colonnes : au plus 2 lignes, seulement des lignes complètes. */
function shownCount(total: number, cols: number) {
  if (total <= cols) return total;
  return Math.min(2, Math.floor(total / cols)) * cols;
}

/**
 * Mobile : une ligne qui défile au doigt dans les deux sens, la carte suivante dépassant pour l'annoncer.
 * Dès 768 px : grille de deux lignes, de 2 × 3 à 2 × 6 selon la largeur disponible ; les produits en trop
 * sont masqués, pour ne jamais laisser de ligne incomplète.
 */
export function ProductRail({ products }: { products: ProductCardView[] }) {
  const items = products.slice(0, 12);
  return (
    <div className="@container">
      <ul className={`${PRODUCT_GRID} max-md:flex max-md:snap-x max-md:snap-mandatory max-md:overflow-x-auto max-md:overscroll-x-contain max-md:[scrollbar-width:none] max-md:[&::-webkit-scrollbar]:hidden`}>
        {items.map((p, i) => (
          <li key={p.id} className={`flex ${PRODUCT_BREAKPOINTS.slice(1).map((b) => (i < shownCount(items.length, b.cols) ? b.show : b.hide)).join(' ')} min-w-0 max-md:w-[44%] max-md:shrink-0 max-md:snap-start [&>article]:w-full`}>
            <ProductCard product={p} />
          </li>
        ))}
      </ul>
    </div>
  );
}
