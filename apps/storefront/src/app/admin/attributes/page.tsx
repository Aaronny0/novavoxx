import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminAttributes } from '@/components/admin/pages/catalog-config';

export const metadata: Metadata = { title: 'Attributs' };

export default function Page() {
  return (
    <Suspense>
      <AdminAttributes />
    </Suspense>
  );
}
