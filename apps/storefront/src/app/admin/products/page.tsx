import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminProducts } from '@/components/admin/pages/products';

export const metadata: Metadata = { title: 'Produits' };

export default function Page() {
  return (
    <Suspense>
      <AdminProducts />
    </Suspense>
  );
}
