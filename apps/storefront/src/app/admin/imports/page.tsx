import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminImports } from '@/components/admin/pages/supply';

export const metadata: Metadata = { title: 'Imports' };

export default function Page() {
  return (
    <Suspense>
      <AdminImports />
    </Suspense>
  );
}
