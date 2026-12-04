import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminBrands } from '@/components/admin/pages/catalog-config';

export const metadata: Metadata = { title: 'Marques' };

export default function Page() {
  return (
    <Suspense>
      <AdminBrands />
    </Suspense>
  );
}
