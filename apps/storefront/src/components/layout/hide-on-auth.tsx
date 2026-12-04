'use client';
import { usePathname } from '@/i18n/navigation';

const AUTH_PATHS = new Set(['/login', '/register', '/forgot-password', '/reset-password']);

/** Masque son contenu (pied de page) sur les pages d'authentification, pour un écran de connexion épuré. */
export function HideOnAuth({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return AUTH_PATHS.has(pathname) ? null : <>{children}</>;
}
