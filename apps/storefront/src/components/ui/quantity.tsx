'use client';
import { useTranslations } from 'next-intl';
import { MinusIcon, PlusIcon } from './icons';

export function Quantity({ value, max, onChange, disabled, label }: { value: number; max?: number; onChange: (v: number) => void; disabled?: boolean; label?: string }) {
  const t = useTranslations('common');
  const top = Math.max(1, Math.min(max ?? 999, 999));
  return (
    <div className="inline-flex h-10 shrink-0 items-center rounded-md ring-1 ring-line-strong pointer-coarse:h-11" role="group" aria-label={label ?? t('quantity')}>
      <button type="button" disabled={disabled || value <= 1} onClick={() => onChange(value - 1)} className="inline-flex size-10 items-center justify-center text-navy disabled:opacity-40 pointer-coarse:size-11" aria-label={t('decrease')}>
        <MinusIcon size={16} />
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={top}
        value={value}
        disabled={disabled}
        aria-label={label ?? t('quantity')}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isInteger(n) && n >= 1) onChange(Math.min(n, top));
        }}
        className="h-10 w-12 bg-transparent text-center text-sm font-semibold text-navy [appearance:textfield] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button type="button" disabled={disabled || value >= top} onClick={() => onChange(value + 1)} className="inline-flex size-10 items-center justify-center text-navy disabled:opacity-40 pointer-coarse:size-11" aria-label={t('increase')}>
        <PlusIcon size={16} />
      </button>
    </div>
  );
}
