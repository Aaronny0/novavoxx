import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminAudit } from '@/components/admin/pages/config';

export const metadata: Metadata = { title: 'Journal' };

export default function Page() {
  return (
    <Suspense>
      <AdminAudit />
    </Suspense>
  );
}
