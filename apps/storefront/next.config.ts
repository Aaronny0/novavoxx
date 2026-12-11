import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? 'http://localhost:4000/api/v1';
// Déploiement sans API : vitrine en lecture seule servie depuis la capture du catalogue.
// NOVAVOX_FORCE_SNAPSHOT=1 simule ce mode en local (`pnpm --filter @novavox/storefront dev:readonly`).
const API_MISSING = Boolean(process.env.NOVAVOX_FORCE_SNAPSHOT || ((process.env.NETLIFY || process.env.VERCEL) && !process.env.API_INTERNAL_URL));

const config: NextConfig = {
  // Dossier de compilation séparé pour les tests e2e (évite le conflit avec un `next dev` en cours).
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  // Netlify sans API configurée : la boutique affiche « catalogue bientôt disponible » au lieu d'une erreur.
  env: {
    NOVAVOX_API_MISSING: API_MISSING ? '1' : '',
  },
  reactStrictMode: true,
  // La capture du catalogue est lue à l'exécution : elle doit accompagner les fonctions serveur.
  outputFileTracingIncludes: { '/**': ['./src/data/catalog-snapshot.json.gz'] },
  poweredByHeader: false,
  transpilePackages: ['@novavox/shared'],
  images: {
    // 90 pour les photos produits (75 les rend floues).
    qualities: [75, 90],
    // Visuels de démonstration en SVG local ; médias distants à déclarer ici (voir QUESTIONS.md).
    dangerouslyAllowSVG: true,
    contentDispositionType: 'attachment',
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    // Photos libres de droits Unsplash (vignettes de catégories).
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'images.icecat.biz' },
    ],
  },
  // L'API est servie sous la même origine : cookies httpOnly first-party, pas de CORS côté navigateur.
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: API_MISSING ? '/api/snapshot/:path*' : `${API_INTERNAL_URL}/:path*` }];
  },
  // Le français n'est plus proposé : ses anciennes adresses renvoient à l'accueil en espagnol.
  async redirects() {
    return [{ source: '/fr/:path*', destination: '/es', permanent: false }];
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
