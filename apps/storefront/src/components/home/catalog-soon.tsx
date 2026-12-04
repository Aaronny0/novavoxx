import { getTranslations } from 'next-intl/server';

/** Affichée à la place des pages boutique tant qu'aucune API n'est configurée (aucune donnée simulée). */
export async function CatalogSoon() {
  const t = await getTranslations('soon');
  return (
    <section className="container-page py-20 text-center sm:py-32">
      <p className="text-xs font-semibold uppercase tracking-[0.28em] text-gold">{t('eyebrow')}</p>
      <h1 className="mx-auto mt-4 max-w-2xl font-display text-3xl font-bold text-navy sm:text-5xl">{t('title')}</h1>
      <p className="mx-auto mt-5 max-w-xl text-muted">{t('body')}</p>
    </section>
  );
}
