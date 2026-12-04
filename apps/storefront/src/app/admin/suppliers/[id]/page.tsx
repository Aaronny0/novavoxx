import type { Metadata } from 'next';
import { AdminSupplier } from '@/components/admin/pages/supply';

export const metadata: Metadata = { title: 'Fournisseur' };

export default async function Page({ params }: PageProps<'/admin/suppliers/[id]'>) {
  const { id } = await params;
  return <AdminSupplier id={id} />;
}
