'use client';
import { useCallback, useState } from 'react';
import type { ProductDetailView } from '@novavox/shared';
import { Gallery } from './gallery';
import { PurchasePanel } from './purchase-panel';

export function ProductView({ product, header }: { product: ProductDetailView; header: React.ReactNode }) {
  const [imageId, setImageId] = useState<string | undefined>();
  const onVariantImage = useCallback((id: string | undefined) => setImageId(id), []);
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-14">
      <Gallery images={product.images} activeId={imageId} />
      <div>
        {header}
        <PurchasePanel product={product} onVariantImage={onVariantImage} />
      </div>
    </div>
  );
}
