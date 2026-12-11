import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AdminPaymentAccount } from '@/components/admin/pages/monitoring';

export const metadata: Metadata = { title: 'Compte de paiement' };

export default function Page() {
  return (
    <Suspense>
      <AdminPaymentAccount />
    </Suspense>
  );
}
