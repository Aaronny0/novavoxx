import type { ProductCardView } from '@novavox/shared';
import { ProductCard } from './product-card';

export function ProductGrid({ products, priorityCount = 0, cols = 'default' }: { products: ProductCardView[]; priorityCount?: number; cols?: 'default' | 'wide' }) {
  return (
    <ul className={cols === 'wide' ? 'grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4' : 'grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 2xl:grid-cols-4'}>
      {products.map((p, i) => (
        <li key={p.id} className="flex [&>article]:w-full">
          <ProductCard product={p} priority={i < priorityCount} />
        </li>
      ))}
    </ul>
  );
}
