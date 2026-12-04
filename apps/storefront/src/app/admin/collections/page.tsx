import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminCollections } from '@/components/admin/pages/catalog-config';

export const metadata: Metadata = { title: 'Collections' };

export default function Page() {
  return (
    <Suspense>
      <AdminCollections />
    </Suspense>
  );
}
