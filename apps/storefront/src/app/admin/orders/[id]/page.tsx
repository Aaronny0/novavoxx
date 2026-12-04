import type { Metadata } from 'next';
import { AdminOrder } from '@/components/admin/pages/orders';

export const metadata: Metadata = { title: 'Commande' };

export default async function Page({ params }: PageProps<'/admin/orders/[id]'>) {
  const { id } = await params;
  return <AdminOrder id={id} />;
}
