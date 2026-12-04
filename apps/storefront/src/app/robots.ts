import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/paths';

/** Indexation : boutique publique ; jamais l'administration, l'API, le compte ni le tunnel de commande. */
export default function robots(): MetadataRoute.Robots {
  const isProd = process.env.NOVAVOX_ENV === 'production';
  return {
    rules: isProd
      ? [{ userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/*/compte', '/*/cuenta', '/*/panier', '/*/carrito', '/*/commande', '/*/pedido', '/*/test-payment', '/*/payment-result'] }]
      : [{ userAgent: '*', disallow: '/' }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
