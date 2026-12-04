import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminCustomers } from '@/components/admin/pages/people';

export const metadata: Metadata = { title: 'Clients' };

export default function Page() {
  return (
    <Suspense>
      <AdminCustomers />
    </Suspense>
  );
}
