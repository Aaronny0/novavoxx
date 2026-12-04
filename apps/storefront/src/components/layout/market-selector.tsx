'use client';
import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import type { MarketView, Locale } from '@novavox/shared';
import { usePathname, useRouter } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { Dialog } from '@/components/ui/dialog';
import { CloseIcon, GlobeIcon } from '@/components/ui/icons';

const LANG_NAMES: Record<string, string> = { fr: 'Français', es: 'Español' };

/** Sélecteur de destination (marché → prix, taxes, livraison) et de langue. */
export function MarketSelector({ markets, activeCode }: { markets: MarketView[]; activeCode: string }) {
  const t = useTranslations('header');
  const tc = useTranslations('common');
  const locale = useLocale() as Locale;
  const [open, setOpen] = useState(false);
  const [market, setMarket] = useState(activeCode);
  const [lang, setLang] = useState<Locale>(locale);
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams();
  const qc = useQueryClient();

  function apply() {
    document.cookie = `nv_market=${market}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    setOpen(false);
    qc.invalidateQueries();
    // @ts-expect-error -- les paramètres de la route courante sont réutilisés tels quels
    router.replace({ pathname, params }, { locale: lang });
    router.refresh();
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex h-10 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-navy hover:bg-frost" aria-haspopup="dialog">
        <GlobeIcon />
        <span className="hidden sm:inline">{activeCode}</span>
        <span className="hidden text-muted sm:inline">· {locale.toUpperCase()}</span>
        <span className="sr-only">{t('marketDialog')}</span>
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} label={t('marketDialog')}>
        <div className="p-6">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">{t('marketDialog')}</h2>
              <p className="mt-1 text-sm text-muted">{t('marketHint')}</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="-mr-2 inline-flex size-10 items-center justify-center rounded-md hover:bg-frost" aria-label={tc('close')}>
              <CloseIcon />
            </button>
          </div>
          <fieldset className="mb-5">
            <legend className="label">{t('market')}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {markets.map((m) => (
                <label key={m.code} className={`flex cursor-pointer items-center gap-3 rounded-md px-3 py-3 ring-1 ${market === m.code ? 'bg-frost ring-slate' : 'ring-line hover:ring-line-strong'}`}>
                  <input type="radio" name="market" value={m.code} checked={market === m.code} onChange={() => setMarket(m.code)} className="accent-navy" />
                  <span className="text-sm">
                    <span className="block font-medium text-navy">{m.name}</span>
                    <span className="text-xs text-muted">{m.displayCurrency}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="mb-6">
            <legend className="label">{t('language')}</legend>
            <div className="flex gap-2">
              {routing.locales.map((l) => (
                <label key={l} className={`flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm ring-1 ${lang === l ? 'bg-frost ring-slate' : 'ring-line'}`}>
                  <input type="radio" name="lang" value={l} checked={lang === l} onChange={() => setLang(l)} className="accent-navy" lang={l} />
                  <span lang={l}>{LANG_NAMES[l] ?? l}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <button type="button" onClick={apply} className="btn-primary w-full">
            {t('apply')}
          </button>
        </div>
      </Dialog>
    </>
  );
}
