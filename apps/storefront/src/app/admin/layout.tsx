import type { Metadata, Viewport } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { Analytics } from '@vercel/analytics/next';
import fr from '@/locales/fr.json';
import { Providers } from '@/components/providers/providers';
import { Toaster } from '@/components/ui/toaster';
import { AdminShell } from '@/components/admin/shell';
import '@/styles/globals.css';

export const metadata: Metadata = {
  title: { default: 'Administration', template: '%s · Admin NOVAVOX' },
  robots: { index: false, follow: false },
  icons: { icon: '/favicon.svg', apple: '/admin/icon-192.png' },
  // PWA : l'administration s'installe seule (portée /admin/), la boutique n'est pas une application.
  manifest: '/admin/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'NV Admin', statusBarStyle: 'black-translucent' },
};
export const viewport: Viewport = { themeColor: '#101B2D', width: 'device-width', initialScale: 1 };

/** Back-office (français) : hors routage localisé de la boutique, jamais indexé. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body className="min-h-dvh">
        <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
          <Providers>
            <AdminShell>{children}</AdminShell>
            <Toaster />
          </Providers>
        </NextIntlClientProvider>
        <Analytics />
      </body>
    </html>
  );
}
