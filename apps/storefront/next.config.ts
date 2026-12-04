import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? 'http://localhost:4000/api/v1';

const config: NextConfig = {
  // Netlify sans API configurée : la boutique affiche « catalogue bientôt disponible » au lieu d'une erreur.
  env: {
    NOVAVOX_API_MISSING:
      (process.env.NETLIFY || process.env.VERCEL) && !process.env.API_INTERNAL_URL ? '1' : '',
  },
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@novavox/shared'],
  images: {
    // Visuels de démonstration en SVG local ; médias distants à déclarer ici (voir QUESTIONS.md).
    dangerouslyAllowSVG: true,
    contentDispositionType: 'attachment',
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    // Photos libres de droits Unsplash (vignettes de catégories).
    remotePatterns: [{ protocol: 'https', hostname: 'images.unsplash.com' }],
  },
  // L'API est servie sous la même origine : cookies httpOnly first-party, pas de CORS côté navigateur.
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${API_INTERNAL_URL}/:path*` }];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};

export default createNextIntlPlugin('./src/i18n/request.ts')(config);
