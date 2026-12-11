'use client';
import { useEffect, useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { minorUnits, type FacetView } from '@novavox/shared';
import { useUrlParams } from '@/hooks/use-url-params';
import { Dialog } from '@/components/ui/dialog';
import { ChevronDown, CloseIcon, FilterIcon } from '@/components/ui/icons';

/**
 * Filtres dynamiques générés à partir des facettes renvoyées par l'API (attributs de la famille de produits).
 * L'état vit dans l'URL : partageable, navigable avec Précédent / Suivant.
 */
export function Filters({ facets, total, hideToggles = [] }: { facets: FacetView[]; total: number; hideToggles?: string[] }) {
  const t = useTranslations('catalog');
  const tc = useTranslations('common');
  const [open, setOpen] = useState(false);
  const { pending } = useUrlParams();
  const body = <FilterBody facets={facets} hideToggles={hideToggles} />;
  return (
    <>
      {/* Reste sous l'en-tête pendant le défilement : les filtres sont toujours à portée. */}
      <div className="sticky top-[var(--header-h)] z-30 -mx-4 mb-2 bg-snow/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:hidden">
        <button type="button" onClick={() => setOpen(true)} className="btn-secondary btn-sm">
          <FilterIcon size={16} /> {t('showFilters')}
        </button>
      </div>
      <aside aria-label={t('filters')} className={`hidden lg:block ${pending ? 'opacity-60 transition-opacity' : ''}`}>
        <h2 className="mb-2 font-display text-sm font-semibold uppercase tracking-[0.16em] text-navy">{t('filters')}</h2>
        {body}
      </aside>
      <Dialog open={open} onClose={() => setOpen(false)} side="left" label={t('filters')}>
        <div className="flex h-14 items-center justify-between border-b border-line px-4">
          <h2 className="text-base font-semibold">{t('filters')}</h2>
          <button type="button" onClick={() => setOpen(false)} className="inline-flex size-11 items-center justify-center rounded-md hover:bg-frost" aria-label={tc('close')}>
            <CloseIcon />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4">{body}</div>
        <div className="border-t border-line p-4">
          <button type="button" className="btn-primary w-full" onClick={() => setOpen(false)}>
            {t('applyFilters', { count: total })}
          </button>
        </div>
      </Dialog>
    </>
  );
}

function FilterBody({ facets, hideToggles }: { facets: FacetView[]; hideToggles: string[] }) {
  const t = useTranslations('catalog');
  const { params, set } = useUrlParams();
  return (
    <div className="divide-y divide-line">
      <Group title={t('filters')} hideTitle>
        <div className="space-y-2.5 py-1">
          {!hideToggles.includes('inStock') ? <Toggle label={t('inStock')} checked={params.get('inStock') === 'true'} onChange={(v) => set({ inStock: v ? 'true' : null })} /> : null}
          {!hideToggles.includes('onSale') ? <Toggle label={t('onSale')} checked={params.get('onSale') === 'true'} onChange={(v) => set({ onSale: v ? 'true' : null })} /> : null}
        </div>
      </Group>
      {facets.map((f) => {
        const key = f.code === 'brand' ? 'brand' : `a.${f.code}`;
        if (f.type === 'options' && f.options?.length) {
          const selected = (params.get(key) ?? '').split(',').filter(Boolean);
          return (
            <Group key={f.code} title={f.name}>
              <ul className="max-h-64 space-y-2 overflow-y-auto py-1 pr-1 pointer-coarse:max-h-none pointer-coarse:space-y-0">
                {f.options.map((o) => (
                  <li key={o.value}>
                    <label className="flex cursor-pointer items-center gap-2.5 text-sm pointer-coarse:min-h-11">
                      <input
                        type="checkbox"
                        className="size-4 accent-navy"
                        checked={selected.includes(o.value)}
                        onChange={(e) => set({ [key]: (e.target.checked ? [...selected, o.value] : selected.filter((x) => x !== o.value)).join(',') || null })}
                      />
                      {o.swatch ? <span aria-hidden className="size-4 rounded-full ring-1 ring-line-strong" style={{ background: o.swatch }} /> : null}
                      <span className="flex-1 text-ink">{o.label}</span>
                      <span className="text-xs text-muted">{o.count}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </Group>
          );
        }
        if (f.type === 'range' && f.min != null && f.max != null && f.max > f.min) {
          return f.code === 'price' ? (
            <Group key={f.code} title={f.name}>
              <PriceRange facet={f} />
            </Group>
          ) : (
            <Group key={f.code} title={f.unit ? `${f.name} (${f.unit})` : f.name}>
              <NumberRange facet={f} paramKey={key} />
            </Group>
          );
        }
        if (f.type === 'boolean') {
          return (
            <Group key={f.code} title={f.name}>
              <Toggle label={t('yes')} checked={params.get(key) === 'true'} onChange={(v) => set({ [key]: v ? 'true' : null })} />
            </Group>
          );
        }
        return null;
      })}
      <Group title={t('rating')}>
        <div className="space-y-2 py-1">
          {[4, 3].map((r) => (
            <label key={r} className="flex cursor-pointer items-center gap-2.5 text-sm pointer-coarse:min-h-11">
              <input type="radio" name="ratingMin" className="accent-navy" checked={params.get('ratingMin') === String(r)} onChange={() => set({ ratingMin: String(r) })} />
              {t('ratingAtLeast', { count: r })}
            </label>
          ))}
        </div>
      </Group>
    </div>
  );
}

function Group({ title, children, hideTitle }: { title: string; children: React.ReactNode; hideTitle?: boolean }) {
  const [open, setOpen] = useState(true);
  const id = useId();
  if (hideTitle) return <div className="py-4">{children}</div>;
  return (
    <div className="py-4">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between text-left text-sm font-semibold text-navy pointer-coarse:min-h-11">
        {title}
        <ChevronDown size={16} className={`text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <div id={id} hidden={!open} className="mt-3">
        {children}
      </div>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink pointer-coarse:min-h-11">
      <input type="checkbox" className="size-4 accent-navy" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

function PriceRange({ facet }: { facet: FacetView }) {
  const t = useTranslations('catalog');
  const { params, set } = useUrlParams();
  const factor = 10 ** minorUnits(facet.unit ?? 'EUR');
  const [min, setMin] = useState(params.get('priceMin') ? String(Number(params.get('priceMin')) / factor) : '');
  const [max, setMax] = useState(params.get('priceMax') ? String(Number(params.get('priceMax')) / factor) : '');
  useEffect(() => {
    setMin(params.get('priceMin') ? String(Number(params.get('priceMin')) / factor) : '');
    setMax(params.get('priceMax') ? String(Number(params.get('priceMax')) / factor) : '');
  }, [params, factor]);
  const apply = () => {
    const toParam = (v: string) => (v ? String(Math.round(Number(v) * factor)) : null);
    const priceMin = toParam(min);
    const priceMax = toParam(max);
    if (priceMin === params.get('priceMin') && priceMax === params.get('priceMax')) return;
    set({ priceMin, priceMax });
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        apply();
      }}
      // Appliqué quand on quitte le formulaire, pas en passant du minimum au maximum (la saisie serait effacée).
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) apply();
      }}
    >
      <div className="flex items-end gap-2">
        <label className="flex-1 text-xs text-muted">
          {t('min')}
          <input type="number" inputMode="decimal" min={0} step="1" value={min} placeholder={String(Math.floor(facet.min! / factor))} onChange={(e) => setMin(e.target.value)} className="field mt-1 h-9 text-sm" />
        </label>
        <span className="pb-2 text-muted">–</span>
        <label className="flex-1 text-xs text-muted">
          {t('max')}
          <input type="number" inputMode="decimal" min={0} step="1" value={max} placeholder={String(Math.ceil(facet.max! / factor))} onChange={(e) => setMax(e.target.value)} className="field mt-1 h-9 text-sm" />
        </label>
        <span className="pb-2 text-xs text-muted">{facet.unit}</span>
      </div>
      <button type="submit" className="btn-secondary btn-sm mt-3 w-full">{t('applyPrice')}</button>
    </form>
  );
}

function NumberRange({ facet, paramKey }: { facet: FacetView; paramKey: string }) {
  const t = useTranslations('catalog');
  const { params, set } = useUrlParams();
  const [cur] = (params.get(paramKey) ?? '..').split('..');
  const curMax = (params.get(paramKey) ?? '..').split('..')[1];
  const [min, setMin] = useState(cur ?? '');
  const [max, setMax] = useState(curMax ?? '');
  const apply = () => set({ [paramKey]: min || max ? `${min}..${max}` : null });
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        apply();
      }}
    >
      <label className="flex-1 text-xs text-muted">
        {t('min')}
        <input type="number" inputMode="decimal" value={min} placeholder={String(facet.min)} onChange={(e) => setMin(e.target.value)} onBlur={apply} className="field mt-1 h-9 text-sm" />
      </label>
      <span className="pb-2 text-muted">–</span>
      <label className="flex-1 text-xs text-muted">
        {t('max')}
        <input type="number" inputMode="decimal" value={max} placeholder={String(facet.max)} onChange={(e) => setMax(e.target.value)} onBlur={apply} className="field mt-1 h-9 text-sm" />
      </label>
    </form>
  );
}
