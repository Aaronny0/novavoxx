import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminContent } from '@/components/admin/pages/commerce';

export const metadata: Metadata = { title: 'Contenus' };

export default function Page() {
  return (
    <Suspense>
      <AdminContent />
    </Suspense>
  );
}
