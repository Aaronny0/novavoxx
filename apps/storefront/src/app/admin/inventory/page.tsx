import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminInventory } from '@/components/admin/pages/supply';

export const metadata: Metadata = { title: 'Stocks' };

export default function Page() {
  return (
    <Suspense>
      <AdminInventory />
    </Suspense>
  );
}
