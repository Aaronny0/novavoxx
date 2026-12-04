import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminDashboard } from '@/components/admin/pages/dashboard';

export const metadata: Metadata = { title: 'Tableau de bord' };

export default function Page() {
  return (
    <Suspense>
      <AdminDashboard />
    </Suspense>
  );
}
