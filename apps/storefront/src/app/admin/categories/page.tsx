import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminCategories } from '@/components/admin/pages/catalog-config';

export const metadata: Metadata = { title: 'Catégories' };

export default function Page() {
  return (
    <Suspense>
      <AdminCategories />
    </Suspense>
  );
}
