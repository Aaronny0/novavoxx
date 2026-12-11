'use client';
import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { reviewSchema, type Locale, type Paginated } from '@novavox/shared';
import type { z } from 'zod';
import { Link } from '@/i18n/navigation';
import { api } from '@/services/api-client';
import { useSession } from '@/hooks/use-session';
import { useErrorMessage } from '@/hooks/use-error-message';
import { useUi } from '@/stores/ui';
import { formatDate } from '@/lib/format';
import { Stars } from './stars';
import { StarIcon } from '@/components/ui/icons';

interface ReviewItem { id: string; rating: number; title: string | null; comment: string; isVerified: boolean; author: string; createdAt: string; adminReply: string | null; edited: boolean }

/** Avis clients publiés après modération ; dépôt réservé aux acheteurs dont la commande est livrée (vérifié côté serveur). */
export function Reviews({ productId, rating }: { productId: string; rating: { average: number; count: number; distribution: Record<number, number> } }) {
  const t = useTranslations('reviews');
  const tc = useTranslations('common');
  const locale = useLocale() as Locale;
  const [sort, setSort] = useState<'recent' | 'rating_desc'>('recent');
  const [page, setPage] = useState(1);
  const { data } = useQuery({ queryKey: ['reviews', productId, sort, page], queryFn: () => api<Paginated<ReviewItem>>('GET', `/reviews/product/${productId}`, { query: { sort, page } }), placeholderData: (p) => p });
  const { data: user } = useSession();
  const eligibility = useQuery({ queryKey: ['reviews', productId, 'eligibility'], queryFn: () => api<{ canReview: boolean; reason?: string }>('GET', `/reviews/product/${productId}/eligibility`), enabled: !!user });

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-0">
      <div className="text-center lg:pr-8 [&_form]:text-left">
        <p className="font-display text-5xl font-bold text-navy">{rating.count ? <>{rating.average.toFixed(1)}<span className="text-3xl text-muted">/5</span></> : '—'}</p>
        <Stars value={rating.average} size={18} />
        <p className="mt-1 text-sm text-muted">{t('summary', { average: rating.average.toFixed(1), count: rating.count })}</p>
        <ul className="mt-4 space-y-1.5 text-left">
          {[5, 4, 3, 2, 1].map((s) => {
            const n = rating.distribution[s] ?? 0;
            const pct = rating.count ? (n / rating.count) * 100 : 0;
            return (
              <li key={s} className="flex items-center gap-2 text-xs text-muted">
                <span className="w-14">{t('stars', { count: s })}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line"><span className="block h-full bg-gold" style={{ width: `${pct}%` }} /></span>
                <span className="w-6 text-right">{n}</span>
              </li>
            );
          })}
        </ul>
        <div className="mt-6 text-sm">
          {!user ? (
            <p className="text-muted"><Link href="/login" className="tap link inline-flex items-center">{t('signInToReview')}</Link></p>
          ) : eligibility.data?.canReview ? (
            <ReviewForm productId={productId} locale={locale} />
          ) : (
            <p className="text-muted">{t('onlyBuyers')}</p>
          )}
        </div>
      </div>
      <div className="min-w-0 lg:border-l lg:border-line lg:pl-8">
        {data && data.total > 1 ? (
          <div className="mb-4 flex justify-end">
            <label className="flex items-center gap-2 text-sm text-muted">
              {t('sort')}
              <select value={sort} onChange={(e) => { setSort(e.target.value as typeof sort); setPage(1); }} className="field h-9 w-auto py-0 text-sm">
                <option value="recent">{t('sortRecent')}</option>
                <option value="rating_desc">{t('sortRating')}</option>
              </select>
            </label>
          </div>
        ) : null}
        {!data?.items.length ? <p className="text-sm text-muted">{t('none')}</p> : null}
        <ul className="grid grid-cols-1 divide-y divide-line md:grid-cols-2 md:gap-x-8 md:divide-y-0 xl:grid-cols-3">
          {data?.items.map((r) => (
            <li key={r.id} className="py-5">
              <div className="flex flex-wrap items-center gap-2">
                <Stars value={r.rating} label={t('stars', { count: r.rating })} />
                {r.title ? <p className="font-semibold text-navy">{r.title}</p> : null}
              </div>
              <p className="mt-1 text-xs text-muted">
                {r.author} · {formatDate(r.createdAt, locale)}
                {r.isVerified ? <span className="ml-2 font-medium text-success">✓ {t('verified')}</span> : null}
              </p>
              <p className="mt-2 whitespace-pre-line text-sm leading-6 text-ink">{r.comment}</p>
              {r.adminReply ? <p className="mt-3 rounded-md bg-snow p-3 text-sm text-ink"><strong className="text-navy">NOVAVOX — </strong>{r.adminReply}</p> : null}
              <ReportButton id={r.id} />
            </li>
          ))}
        </ul>
        {data && data.totalPages > 1 ? (
          <div className="mt-4 flex gap-2">
            <button type="button" className="btn-secondary btn-sm tap" aria-label={tc('previous')} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>←</button>
            <button type="button" className="btn-secondary btn-sm tap" aria-label={tc('next')} disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)}>→</button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ReportButton({ id }: { id: string }) {
  const t = useTranslations('reviews');
  const [done, setDone] = useState(false);
  const { data: user } = useSession();
  const errorMessage = useErrorMessage();
  const notify = useUi((s) => s.notify);
  if (!user) return null;
  if (done) return <p className="mt-2 text-xs text-muted">{t('reported')}</p>;
  return (
    <button
      type="button"
      className="tap mt-2 text-xs text-muted underline underline-offset-4 hover:text-navy"
      onClick={async () => {
        const reason = window.prompt(t('reportReason'));
        if (!reason || reason.trim().length < 3) return;
        try {
          await api('POST', `/reviews/${id}/report`, { body: { reason } });
          setDone(true);
        } catch (e) {
          notify('error', errorMessage(e));
        }
      }}
    >
      {t('report')}
    </button>
  );
}

function ReviewForm({ productId, locale }: { productId: string; locale: Locale }) {
  const t = useTranslations('reviews');
  const tv = useTranslations('validation');
  const qc = useQueryClient();
  const errorMessage = useErrorMessage();
  const [done, setDone] = useState(false);
  const form = useForm<z.infer<typeof reviewSchema>>({ resolver: zodResolver(reviewSchema), defaultValues: { rating: 5, locale } });
  const m = useMutation({
    mutationFn: (v: z.infer<typeof reviewSchema>) => api('POST', `/reviews/product/${productId}`, { body: v }),
    onSuccess: () => {
      setDone(true);
      qc.invalidateQueries({ queryKey: ['reviews', productId] });
    },
  });
  if (done) return <p role="status" className="font-medium text-success">{t('submitted')}</p>;
  const rating = form.watch('rating');
  return (
    <form onSubmit={form.handleSubmit((v) => m.mutate(v))} className="space-y-3" noValidate>
      <p className="font-semibold text-navy">{t('write')}</p>
      <fieldset>
        <legend className="label">{t('rating')}</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((s) => (
            <label key={s} className="tap flex cursor-pointer items-center justify-center text-gold has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-slate">
              <input type="radio" className="sr-only" value={s} checked={rating === s} onChange={() => form.setValue('rating', s)} />
              <StarIcon size={24} filled={rating >= s} className={rating >= s ? '' : 'text-line-strong'} />
              <span className="sr-only">{t('stars', { count: s })}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label className="label" htmlFor="rv-title">{t('titleLabel')}</label>
        <input id="rv-title" className="field" {...form.register('title')} />
      </div>
      <div>
        <label className="label" htmlFor="rv-comment">{t('comment')}</label>
        <textarea id="rv-comment" rows={4} className="field h-auto py-2" aria-invalid={!!form.formState.errors.comment} {...form.register('comment')} />
        {form.formState.errors.comment ? <p className="mt-1 text-xs text-danger">{tv('min')}</p> : null}
      </div>
      {m.isError ? <p role="alert" className="text-xs text-danger">{errorMessage(m.error)}</p> : null}
      <button type="submit" disabled={m.isPending} className="btn-primary btn-sm">{t('submit')}</button>
    </form>
  );
}
