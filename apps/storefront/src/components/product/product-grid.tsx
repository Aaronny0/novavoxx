import type { ProductCardView } from '@novavox/shared';
import { ProductCard } from './product-card';

export function ProductGrid({ products, priorityCount = 0 }: { products: ProductCardView[]; priorityCount?: number; /** Conservé pour compatibilité : toutes les grilles ont désormais 6 colonnes. */ cols?: 'default' | 'wide' }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
      {products.map((p, i) => (
        <li key={p.id} className="flex [&>article]:w-full">
          <ProductCard product={p} priority={i < priorityCount} />
        </li>
      ))}
    </ul>
  );
}
