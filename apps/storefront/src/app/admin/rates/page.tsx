import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminRates } from '@/components/admin/pages/config';

export const metadata: Metadata = { title: 'Taux de change' };

export default function Page() {
  return (
    <Suspense>
      <AdminRates />
    </Suspense>
  );
}
