'use client';
import { usePathname } from '@/i18n/navigation';

const AUTH_PATHS = ['/login', '/register', '/forgot-password', '/reset-password'];

/**
 * Masque son contenu sur les pages d'authentification (écran de connexion épuré, sans en-tête ni pied de page)
 * et sur les chemins supplémentaires donnés dans `also` (ex. `/contact` pour le pied de page).
 */
export function HideOnAuth({ children, also = [] }: { children: React.ReactNode; also?: string[] }) {
  const pathname = usePathname();
  return AUTH_PATHS.includes(pathname) || also.includes(pathname) ? null : <>{children}</>;
}
