import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { Locale } from '@novavox/shared';
import { redirect } from '@/i18n/navigation';
import { apiGetOrNull } from '@/services/api-server';
import { Markdown } from '@/components/ui/markdown';
import { alternates } from '@/lib/seo';
import { formatDate } from '@/lib/format';

interface ContentPage { key: string; slug: string; title: string; body: string; slugs: Record<string, string>; updatedAt: string; missingTranslation: boolean }
type Props = PageProps<'/[locale]/page/[slug]'>;

const load = (slug: string, locale: string) => apiGetOrNull<ContentPage>(`/content/pages/${encodeURIComponent(slug)}`, { locale, revalidate: 300, tags: ['content'] });

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const p = await load(slug, locale);
  if (!p) return {};
  const description = p.body.replace(/[#*>|[\]()_-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 155);
  return { title: p.title, description, alternates: alternates('/page/[slug]', p.slugs, locale) };
}

export default async function ContentPageView({ params }: Props) {
  const { locale, slug } = (await params) as { locale: Locale; slug: string };
  setRequestLocale(locale);
  const p = await load(slug, locale);
  if (!p) notFound();
  // Clé technique ou slug d'une autre langue → URL canonique traduite.
  if (p.slug && p.slug !== slug) redirect({ href: { pathname: '/page/[slug]', params: { slug: p.slug } }, locale });
  const t = await getTranslations('common');
  return (
    <article className="container-page max-w-3xl py-10 sm:py-14">
      <h1 className="text-3xl font-semibold tracking-tight text-navy sm:text-4xl">{p.title}</h1>
      <p className="mt-2 text-xs text-muted">{t('updatedOn', { date: formatDate(p.updatedAt, locale) })}</p>
      {p.missingTranslation ? <p className="mt-4 rounded-md bg-frost px-4 py-2 text-sm text-slate">{t('missingTranslation')}</p> : null}
      <div className="mt-8"><Markdown source={p.body} /></div>
    </article>
  );
}
