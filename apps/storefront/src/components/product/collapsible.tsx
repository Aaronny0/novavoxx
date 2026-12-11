'use client';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronDown } from '@/components/ui/icons';
import { cx } from '@/lib/format';

/** Contenu long replié avec un fondu ; le bouton n'apparaît que si quelque chose dépasse réellement. */
export function Collapsible({ children }: { children: ReactNode }) {
  const t = useTranslations('product');
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el?.firstElementChild) return;
    const check = () => setOverflows(el.firstElementChild!.scrollHeight > 288 + 8);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <div ref={ref} id={id} className={cx('relative', !open && 'max-h-72 overflow-hidden')}>
        <div>{children}</div>
        {overflows && !open ? <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white" /> : null}
      </div>
      {overflows ? (
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)} className="mx-auto mt-3 flex min-h-11 items-center gap-1.5 px-4 text-sm font-semibold text-navy">
          {open ? t('showLess') : t('showMore')}
          <ChevronDown size={18} className={cx('transition-transform', open && 'rotate-180')} />
        </button>
      ) : null}
    </>
  );
}
