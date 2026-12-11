import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { Locale } from '@novavox/shared';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Markdown } from '@/components/ui/markdown';
import { Link } from '@/i18n/navigation';
import { apiGetOrNull } from '@/services/api-server';
import { formatDate } from '@/lib/format';

interface Article { slug: string; title: string; body: string; imageUrl: string | null; publishedAt: string; status: string }
type Props = PageProps<'/[locale]/news/[slug]'>;

const load = (slug: string, locale: string) => apiGetOrNull<Article>(`/content/articles/${encodeURIComponent(slug)}`, { locale, revalidate: 60, tags: ['content'] });

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const a = await load(slug, locale);
  return a ? { title: a.title, description: a.body.replace(/[#*]/g, '').replace(/\s+/g, ' ').trim().slice(0, 155) } : {};
}

export default async function ArticlePage({ params }: Props) {
  const { locale, slug } = (await params) as { locale: Locale; slug: string };
  setRequestLocale(locale);
  const a = await load(slug, locale);
  if (!a) notFound();
  const t = await getTranslations('news');
  return (
    <article className="container-page max-w-3xl py-10 sm:py-14">
      <Link href="/news" className="text-sm text-slate hover:text-navy">← {t('back')}</Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-navy sm:text-4xl">{a.title}</h1>
      <p className="mt-2 text-xs text-muted">
        {formatDate(a.publishedAt, locale)}
        {a.status === 'DRAFT' ? <span className="ml-2 rounded bg-frost px-1.5 py-0.5">{t('draft')}</span> : null}
      </p>
      {a.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={a.imageUrl} alt="" className="mt-6 w-full rounded-xl" />
      ) : null}
      <div className="mt-8"><Markdown source={a.body} /></div>
    </article>
  );
}
