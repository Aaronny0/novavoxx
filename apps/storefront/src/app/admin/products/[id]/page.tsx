import type { Metadata } from 'next';
import { AdminProductEditor } from '@/components/admin/pages/products';

export const metadata: Metadata = { title: 'Produit' };

export default async function Page({ params }: PageProps<'/admin/products/[id]'>) {
  const { id } = await params;
  return <AdminProductEditor id={id === 'new' ? null : id} />;
}
