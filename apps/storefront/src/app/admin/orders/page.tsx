import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminOrders } from '@/components/admin/pages/orders';

export const metadata: Metadata = { title: 'Commandes' };

export default function Page() {
  return (
    <Suspense>
      <AdminOrders />
    </Suspense>
  );
}
