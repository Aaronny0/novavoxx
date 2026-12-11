import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminAnalytics } from '@/components/admin/pages/monitoring';

export const metadata: Metadata = { title: 'Visites et clics' };

export default function Page() {
  return (
    <Suspense>
      <AdminAnalytics />
    </Suspense>
  );
}
