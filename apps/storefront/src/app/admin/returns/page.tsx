import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminReturns } from '@/components/admin/pages/people';

export const metadata: Metadata = { title: 'Retours' };

export default function Page() {
  return (
    <Suspense>
      <AdminReturns />
    </Suspense>
  );
}
