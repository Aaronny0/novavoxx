'use client';
import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import type { MarketView } from '@novavox/shared';
import { Dialog } from '@/components/ui/dialog';
import { countryName } from '@/lib/format';
import { CloseIcon, GlobeIcon } from '@/components/ui/icons';

/** Sélecteur de destination (marché → prix, taxes, livraison). */
export function MarketSelector({ markets, activeCode, variant = 'icon' }: { markets: MarketView[]; activeCode: string; variant?: 'icon' | 'row' }) {
  const t = useTranslations('header');
  const tc = useTranslations('common');
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [market, setMarket] = useState(activeCode);
  const router = useRouter();
  const qc = useQueryClient();

  function apply() {
    document.cookie = `nv_market=${market}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    setOpen(false);
    qc.invalidateQueries();
    router.refresh();
  }

  return (
    <>
      {variant === 'row' ? (
        <button type="button" onClick={() => setOpen(true)} className="flex min-h-11 w-full items-center gap-3 rounded-2xl bg-black/[0.04] px-4 py-2 text-left text-[13px] font-medium text-black" aria-haspopup="dialog">
          <GlobeIcon />
          <span className="flex-1">{t('marketDialog')}</span>
          <span className="text-stone">{activeCode}</span>
        </button>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="hidden h-11 w-10 shrink-0 items-center justify-center gap-1.5 rounded-md text-sm font-medium text-navy hover:bg-frost min-[360px]:inline-flex min-[400px]:w-11 xl:w-auto xl:px-2" aria-haspopup="dialog">
          <GlobeIcon />
          <span className="hidden xl:inline">{activeCode}</span>
          <span className="sr-only">{t('marketDialog')}</span>
        </button>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} label={t('marketDialog')}>
        <div className="p-6">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">{t('marketDialog')}</h2>
              <p className="mt-1 text-sm text-muted">{t('marketHint')}</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="-mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-md hover:bg-frost" aria-label={tc('close')}>
              <CloseIcon />
            </button>
          </div>
          <fieldset className="mb-6">
            <legend className="label">{t('market')}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {markets.map((m) => (
                <label key={m.code} className={`flex cursor-pointer items-center gap-3 rounded-md px-3 py-3 ring-1 ${market === m.code ? 'bg-frost ring-slate' : 'ring-line hover:ring-line-strong'}`}>
                  <input type="radio" name="market" value={m.code} checked={market === m.code} onChange={() => setMarket(m.code)} className="accent-navy" />
                  <span className="text-sm">
                    <span className="block font-medium text-navy">{countryName(m, locale)}</span>
                    <span className="text-xs text-muted">{m.displayCurrency}</span>
                  </span>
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
