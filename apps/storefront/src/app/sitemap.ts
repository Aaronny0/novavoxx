import type { MetadataRoute } from 'next';
import { getPathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { SITE_URL } from '@/lib/paths';
import { API_MISSING } from '@/lib/api-availability';
import { snapshotLookup } from '@/services/snapshot';

const API = process.env.API_INTERNAL_URL ?? 'http://localhost:4000/api/v1';

interface SitemapData {
  products: Array<{ slugs: Record<string, string>; updatedAt: string }>;
  categories: Array<{ slugs: Record<string, string>; updatedAt: string }>;
  collections: Array<{ slug: string; updatedAt: string }>;
  pages: Array<{ slugs: Record<string, string>; updatedAt: string }>;
}

export const revalidate = 3600;

type Href = Parameters<typeof getPathname>[0]['href'];
const url = (href: Href, locale: string) => SITE_URL + getPathname({ href, locale });

/** Entrée multilingue : une URL par langue disponible + alternates hreflang. */
function entry(build: (l: string) => Href | null, lastModified?: string, priority?: number): MetadataRoute.Sitemap {
  const langs = routing.locales.filter((l) => build(l));
  const languages = Object.fromEntries(langs.map((l) => [l, url(build(l)!, l)]));
  return langs.map((l) => ({ url: languages[l]!, lastModified: lastModified ? new Date(lastModified) : undefined, priority, alternates: { languages } }));
}

/** Plan du site généré à partir des seules données publiées (API). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const statics = ['/', '/promotions', '/new', '/best-sellers', '/contact'] as const;
  const out: MetadataRoute.Sitemap = statics.flatMap((p) => entry(() => p, undefined, p === '/' ? 1 : 0.6));
  let data: SitemapData | null = null;
  try {
    if (API_MISSING) {
      const hit = await snapshotLookup('/sitemap', new URLSearchParams(), 'fr');
      if (hit.found) data = hit.body as SitemapData;
    } else {
      const res = await fetch(`${API}/sitemap`, { next: { revalidate } });
      if (res.ok) data = (await res.json()) as SitemapData;
    }
  } catch {
    /* API indisponible : plan réduit aux pages statiques */
  }
  if (!data) return out;
  for (const c of data.categories) out.push(...entry((l) => (c.slugs[l] ? { pathname: '/category/[slug]', params: { slug: c.slugs[l]! } } : null), c.updatedAt, 0.8));
  for (const p of data.products) out.push(...entry((l) => (p.slugs[l] ? { pathname: '/product/[slug]', params: { slug: p.slugs[l]! } } : null), p.updatedAt, 0.7));
  for (const c of data.collections) out.push(...entry(() => ({ pathname: '/collection/[slug]', params: { slug: c.slug } }), c.updatedAt, 0.5));
  for (const p of data.pages) out.push(...entry((l) => (p.slugs[l] ? { pathname: '/page/[slug]', params: { slug: p.slugs[l]! } } : null), p.updatedAt, 0.3));
  return out;
}
