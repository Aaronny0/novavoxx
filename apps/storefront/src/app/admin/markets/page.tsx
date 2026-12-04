import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminMarkets } from '@/components/admin/pages/config';

export const metadata: Metadata = { title: 'Marchés' };

export default function Page() {
  return (
    <Suspense>
      <AdminMarkets />
    </Suspense>
  );
}
