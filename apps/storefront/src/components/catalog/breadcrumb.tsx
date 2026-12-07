import { getTranslations } from 'next-intl/server';
import type { BreadcrumbItem } from '@novavox/shared';
import { Link } from '@/i18n/navigation';
import { JsonLd } from '@/components/seo/json-ld';
import { SITE_URL } from '@/lib/paths';

export async function Breadcrumb({ items, locale }: { items: BreadcrumbItem[]; locale: string }) {
  const t = await getTranslations('catalog');
  const seg = locale === 'fr' ? 'categorie' : 'categoria';
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [{ name: t('home'), slug: '' }, ...items].map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: 'slug' in it && it.slug ? `${SITE_URL}/${locale}/${seg}/${it.slug}` : `${SITE_URL}/${locale}` })),
        }}
      />
      <nav aria-label={t('breadcrumb')} className="mb-5 text-sm">
        <ol className="flex flex-wrap items-center gap-x-1.5 text-muted [&_a]:inline-block [&_a]:pointer-coarse:min-w-11 [&_a]:pointer-coarse:py-2.5">
          <li>
            <Link href="/" className="hover:text-navy">{t('home')}</Link>
          </li>
          {items.map((it, i) => (
            <li key={`${it.name}-${i}`} className="flex items-center gap-1.5">
              <span aria-hidden>/</span>
              {i === items.length - 1 || !it.slug || it.type !== 'category' ? (
                <span aria-current={i === items.length - 1 ? 'page' : undefined} className={i === items.length - 1 ? 'text-ink' : ''}>{it.name}</span>
              ) : (
                <Link href={{ pathname: '/category/[slug]', params: { slug: it.slug } }} className="hover:text-navy">{it.name}</Link>
              )}
            </li>
          ))}
        </ol>
      </nav>
    </>
  );
}
