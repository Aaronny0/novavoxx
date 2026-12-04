import type { ProductCardView } from '@novavox/shared';
import { ProductCard } from './product-card';

/** Rangée défilante (mobile) / grille (desktop) de cartes produits. */
export function ProductRail({ products }: { products: ProductCardView[] }) {
  return (
    <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-5 sm:overflow-visible sm:px-0 lg:grid-cols-4">
      {products.map((p) => (
        <li key={p.id} className="flex w-[68%] shrink-0 snap-start sm:w-auto [&>article]:w-full">
          <ProductCard product={p} />
        </li>
      ))}
    </ul>
  );
}
