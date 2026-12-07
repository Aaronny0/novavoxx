'use client';
import { useTranslations } from 'next-intl';
import { useUrlParams } from '@/hooks/use-url-params';
import { ChevronLeft, ChevronRight } from '@/components/ui/icons';

export function Pagination({ page, totalPages }: { page: number; totalPages: number }) {
  const t = useTranslations('common');
  const { params, pathname } = useUrlParams();
  if (totalPages <= 1) return null;
  const href = (p: number) => {
    const n = new URLSearchParams(params.toString());
    if (p <= 1) n.delete('page');
    else n.set('page', String(p));
    const s = n.toString();
    return s ? `${pathname}?${s}` : pathname;
  };
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1).filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1);
  return (
    <nav aria-label={t('page', { page, total: totalPages })} className="mt-10 flex flex-wrap items-center justify-center gap-1">
      {page > 1 ? <a href={href(page - 1)} rel="prev" className="tap inline-flex size-10 items-center justify-center rounded-md ring-1 ring-line hover:ring-navy" aria-label={t('previous')}><ChevronLeft size={18} /></a> : null}
      {pages.map((p, i) => (
        <span key={p} className="flex items-center">
          {i > 0 && p - pages[i - 1]! > 1 ? <span className="px-1 text-muted">…</span> : null}
          <a href={href(p)} aria-current={p === page ? 'page' : undefined} className={`tap inline-flex size-10 items-center justify-center rounded-md text-sm font-medium ${p === page ? 'bg-navy text-white' : 'ring-1 ring-line hover:ring-navy'}`}>{p}</a>
        </span>
      ))}
      {page < totalPages ? <a href={href(page + 1)} rel="next" className="tap inline-flex size-10 items-center justify-center rounded-md ring-1 ring-line hover:ring-navy" aria-label={t('next')}><ChevronRight size={18} /></a> : null}
    </nav>
  );
}
