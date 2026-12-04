import type { Metadata } from 'next';
import { AdminCustomer } from '@/components/admin/pages/people';

export const metadata: Metadata = { title: 'Client' };

export default async function Page({ params }: PageProps<'/admin/customers/[id]'>) {
  const { id } = await params;
  return <AdminCustomer id={id} />;
}
