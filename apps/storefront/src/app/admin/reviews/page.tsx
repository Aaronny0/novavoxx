import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminReviews } from '@/components/admin/pages/people';

export const metadata: Metadata = { title: 'Avis' };

export default function Page() {
  return (
    <Suspense>
      <AdminReviews />
    </Suspense>
  );
}
