import type { Metadata } from 'next';
import type { Locale } from '@novavox/shared';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeading } from '@/components/catalog/page-heading';
import { Link } from '@/i18n/navigation';
import { apiGetOrNull } from '@/services/api-server';
import { alternates } from '@/lib/seo';
import { formatDate } from '@/lib/format';

interface ArticleList { items: Array<{ slug: string; title: string; imageUrl: string | null; publishedAt: string; status: string }>; page: number; totalPages: number }

export async function generateMetadata({ params }: PageProps<'/[locale]/news'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'news' });
  return { title: t('title'), alternates: alternates('/news', null, locale) };
}

export default async function NewsPage({ params, searchParams }: PageProps<'/[locale]/news'>) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations('news');
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const list = await apiGetOrNull<ArticleList>(`/content/articles?page=${page}`, { locale, revalidate: 60, tags: ['content'] });
  const pageLink = (n: number) => ({ pathname: '/news' as const, query: { page: n } });
  const button = 'rounded-full border border-snow px-4 py-2 text-sm text-navy hover:bg-frost';

  return (
    <div className="container-page py-8 sm:py-10">
      <PageHeading title={t('title')} />
      {!list?.items.length ? <p className="mt-8 text-slate">{t('empty')}</p> : (
        <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {list.items.map((a) => (
            <li key={a.slug}>
              <Link href={{ pathname: '/news/[slug]', params: { slug: a.slug } }} className="group block">
                {a.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.imageUrl} alt="" loading="lazy" className="aspect-video w-full rounded-xl object-cover" />
                ) : <div className="aspect-video w-full rounded-xl bg-frost" />}
                <p className="mt-3 text-xs text-muted">
                  {formatDate(a.publishedAt, locale)}
                  {a.status === 'DRAFT' ? <span className="ml-2 rounded bg-frost px-1.5 py-0.5">{t('draft')}</span> : null}
                </p>
                <h2 className="mt-1 text-base font-semibold text-navy group-hover:underline">{a.title}</h2>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {list && list.totalPages > 1 ? (
        <nav className="mt-10 flex items-center justify-center gap-3">
          {list.page > 1 ? <Link href={pageLink(list.page - 1)} className={button}>{t('previous')}</Link> : null}
          <span className="text-sm text-slate">{list.page} / {list.totalPages}</span>
          {list.page < list.totalPages ? <Link href={pageLink(list.page + 1)} className={button}>{t('next')}</Link> : null}
        </nav>
      ) : null}
    </div>
  );
}
