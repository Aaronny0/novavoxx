import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminNotifications } from '@/components/admin/pages/monitoring';

export const metadata: Metadata = { title: 'Notifications' };

export default function Page() {
  return (
    <Suspense>
      <AdminNotifications />
    </Suspense>
  );
}
