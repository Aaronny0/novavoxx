import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import { routing } from './routing';

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  return {
    locale,
    messages: (await import(`../locales/${locale}.json`)).default,
    timeZone: 'Europe/Paris',
    // Une clé manquante est signalée (journal) sans casser l'affichage : on montre la clé.
    onError(error) {
      if (process.env.NODE_ENV !== 'production') console.warn(`[i18n] ${error.message}`);
    },
    getMessageFallback({ namespace, key }) {
      return `${namespace ? `${namespace}.` : ''}${key}`;
    },
  };
});
