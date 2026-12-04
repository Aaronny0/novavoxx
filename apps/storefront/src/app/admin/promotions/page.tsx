import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminPromotions } from '@/components/admin/pages/commerce';

export const metadata: Metadata = { title: 'Promotions' };

export default function Page() {
  return (
    <Suspense>
      <AdminPromotions />
    </Suspense>
  );
}
