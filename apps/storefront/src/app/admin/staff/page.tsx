import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminStaff } from '@/components/admin/pages/config';

export const metadata: Metadata = { title: 'Équipe' };

export default function Page() {
  return (
    <Suspense>
      <AdminStaff />
    </Suspense>
  );
}
