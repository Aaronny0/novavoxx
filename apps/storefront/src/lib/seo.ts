import type { Metadata } from 'next';
import { getPathname } from '@/i18n/navigation';
import { routing, type AppPathname } from '@/i18n/routing';

/** URL canonique + hreflang pour une route à slug traduit. */
export function alternates(pathname: AppPathname, slugs: Record<string, string> | null, locale: string): Metadata['alternates'] {
  const build = (l: string) => {
    const slug = slugs?.[l];
    const href = (slug ? { pathname, params: { slug } } : pathname) as Parameters<typeof getPathname>[0]['href'];
    return getPathname({ href, locale: l });
  };
  const languages = Object.fromEntries(routing.locales.filter((l) => !slugs || slugs[l]).map((l) => [l, build(l)]));
  return { canonical: build(locale), languages: { ...languages, 'x-default': build(routing.defaultLocale) } };
}
