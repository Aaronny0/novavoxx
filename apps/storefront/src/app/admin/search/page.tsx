import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminSearch } from '@/components/admin/pages/commerce';

export const metadata: Metadata = { title: 'Recherche & traductions' };

export default function Page() {
  return (
    <Suspense>
      <AdminSearch />
    </Suspense>
  );
}
