import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminSettings } from '@/components/admin/pages/config';

export const metadata: Metadata = { title: 'Paramètres' };

export default function Page() {
  return (
    <Suspense>
      <AdminSettings />
    </Suspense>
  );
}
