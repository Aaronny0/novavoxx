import type { ProductCardView } from '@novavox/shared';
import { ProductCard } from './product-card';
import { PRODUCT_GRID } from './grid';

export function ProductGrid({ products, priorityCount = 0 }: { products: ProductCardView[]; priorityCount?: number; /** Conservé pour compatibilité : le nombre de colonnes suit la largeur disponible. */ cols?: 'default' | 'wide' }) {
  return (
    <div className="@container">
      <ul className={PRODUCT_GRID}>
        {products.map((p, i) => (
          <li key={p.id} className="flex min-w-0 [&>article]:w-full">
            <ProductCard product={p} priority={i < priorityCount} />
          </li>
        ))}
      </ul>
    </div>
  );
}
