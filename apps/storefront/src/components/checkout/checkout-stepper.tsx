'use client';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { CartIcon, CheckIcon, TruckIcon, CardIcon } from '@/components/ui/icons';
import { cx } from '@/lib/format';

const STEPS = [
  { key: 'cart', icon: CartIcon },
  { key: 'delivery', icon: TruckIcon },
  { key: 'payment', icon: CardIcon },
] as const;

/**
 * Fil du tunnel d'achat : Panier → Livraison → Paiement. Les étapes passées sont cochées ;
 * le panier reste cliquable pour revenir modifier les articles.
 */
export function CheckoutStepper({ current }: { current: 0 | 1 | 2 }) {
  const t = useTranslations('stepper');
  return (
    <nav aria-label={t('label')} className="mb-6 sm:mb-8">
      <ol className="flex items-center">
        {STEPS.map((s, i) => {
          const done = i < current;
          const active = i === current;
          const Icon = done ? CheckIcon : s.icon;
          const pill = (
            <span
              className={cx(
                'inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold sm:h-10 sm:px-4 sm:text-sm',
                active ? 'bg-navy text-white' : done ? 'bg-frost text-navy ring-1 ring-glacier' : 'bg-white text-muted ring-1 ring-line',
              )}
            >
              <Icon size={16} />
              {t(s.key)}
            </span>
          );
          return (
            <li key={s.key} className={cx('flex items-center', i < STEPS.length - 1 && 'flex-1')} aria-current={active ? 'step' : undefined}>
              {done && s.key === 'cart' ? <Link href="/cart" className="rounded-full">{pill}</Link> : pill}
              {i < STEPS.length - 1 ? <span aria-hidden className={cx('mx-2 h-0.5 flex-1 rounded-full sm:mx-3', done ? 'bg-navy' : 'bg-line')} /> : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
