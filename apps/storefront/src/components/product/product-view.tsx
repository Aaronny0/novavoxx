'use client';
import { useCallback, useState, type ReactNode } from 'react';
import type { ProductDetailView } from '@novavox/shared';
import { Gallery } from './gallery';
import { ProductActions } from './product-actions';
import { PurchasePanel } from './purchase-panel';

/**
 * Haut de fiche. Mobile : titre, photos, achat, puis offres et résumé. Dès 980 px : photos à gauche, achat à droite.
 * Dès 1280 px : trois colonnes — photos, offres et résumé, bloc d'achat.
 */
export function ProductView({ product, header, details }: { product: ProductDetailView; header: ReactNode; details: ReactNode }) {
  const [imageId, setImageId] = useState<string | undefined>();
  const onVariantImage = useCallback((id: string | undefined) => setImageId(id), []);
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-x-10 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,23rem)] xl:gap-x-8">
      <div className="min-w-0 lg:col-start-1 lg:row-start-1">
        {header}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1">
            <Gallery images={product.images} activeId={imageId} />
          </div>
          <ProductActions product={product} />
        </div>
      </div>
      <div id="buy" className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 xl:col-start-3 xl:row-span-1">
        <PurchasePanel product={product} onVariantImage={onVariantImage} />
      </div>
      <div className="min-w-0 lg:col-start-1 lg:row-start-2 xl:col-start-2 xl:row-start-1">{details}</div>
    </div>
  );
}
