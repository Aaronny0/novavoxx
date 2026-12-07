import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { BreadcrumbItem, CategoryNode, Locale } from '@novavox/shared';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link, redirect } from '@/i18n/navigation';
import { apiGetOrNull } from '@/services/api-server';
import { Listing } from '@/components/catalog/listing';
import { Breadcrumb } from '@/components/catalog/breadcrumb';
import { PageHeading } from '@/components/catalog/page-heading';
import { alternates } from '@/lib/seo';

interface CategoryData {
  node: CategoryNode;
  seoTitle?: string;
  seoDescription?: string;
  slugs: Record<string, string>;
  missingTranslation: boolean;
  breadcrumb: BreadcrumbItem[];
}
type Props = PageProps<'/[locale]/category/[slug]'>;

const load = (slug: string, locale: string) => apiGetOrNull<CategoryData>(`/categories/${encodeURIComponent(slug)}`, { locale, revalidate: 120 });

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const c = await load(slug, locale);
  if (!c) return {};
  return { title: c.seoTitle?.replace(/ \| NOVAVOX$/, '') ?? c.node.name, description: c.seoDescription ?? c.node.description, alternates: alternates('/category/[slug]', c.slugs, locale) };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { locale, slug } = (await params) as { locale: Locale; slug: string };
  setRequestLocale(locale);
  const c = await load(slug, locale);
  if (!c) notFound();
  // Slug d'une autre langue (changement de langue, lien ancien) → URL canonique de la langue courante.
  if (c.node.slug !== slug) redirect({ href: { pathname: '/category/[slug]', params: { slug: c.node.slug }, query: (await searchParams) as Record<string, string> }, locale });
  const t = await getTranslations('catalog');
  const tc = await getTranslations('common');
  return (
    <div className="container-page py-8 sm:py-10">
      <Breadcrumb items={c.breadcrumb} locale={locale} />
      <PageHeading title={c.node.name} intro={c.node.description} />
      {c.missingTranslation ? <p className="-mt-5 mb-6 text-xs text-muted">{tc('missingTranslation')}</p> : null}
      {c.node.children.length ? (
        <nav aria-label={t('subcategories')} className="-mt-2 mb-8 flex flex-wrap gap-2">
          {c.node.children.map((s) => (
            <Link key={s.id} href={{ pathname: '/category/[slug]', params: { slug: s.slug } }} className="tap inline-flex items-center rounded-full bg-white px-4 py-2 text-sm font-medium text-navy ring-1 ring-line hover:ring-navy">
              {s.name}
            </Link>
          ))}
        </nav>
      ) : null}
      <Listing locale={locale} searchParams={await searchParams} fixed={{ category: c.node.slug }} />
    </div>
  );
}
