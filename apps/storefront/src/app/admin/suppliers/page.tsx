import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminSuppliers } from '@/components/admin/pages/supply';

export const metadata: Metadata = { title: 'Fournisseurs' };

export default function Page() {
  return (
    <Suspense>
      <AdminSuppliers />
    </Suspense>
  );
}
