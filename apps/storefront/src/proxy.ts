import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

export default createMiddleware(routing);

export const config = {
  // Tout sauf l'API proxifiée, les fichiers internes Next et les fichiers statiques.
  matcher: ['/((?!api|admin|_next|_vercel|demo|.*\\..*).*)'],
};
