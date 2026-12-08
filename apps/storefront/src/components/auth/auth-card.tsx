import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { CheckIcon, ChevronLeft, ShieldIcon } from '@/components/ui/icons';
import { Link } from '@/i18n/navigation';
import { Logo } from '@/components/layout/logo';

// Photo libre de droits (Unsplash), cadrée verticalement pour le panneau d'accueil.
const AUTH_PHOTO = 'https://images.unsplash.com/photo-1637370428718-8538273bded4?w=1100&h=1400&fit=crop&auto=format&q=80';

/**
 * Carte d’authentification en deux panneaux, centrée dans l’écran (la page n’a ni en-tête ni pied de page : un lien de retour au-dessus et une mention de sécurité en dessous l’ancrent) : photo de marque + avantages à gauche, logo (retour à l’accueil) et formulaire à droite.
 * Les champs (.field) et boutons (.btn-primary) des formulaires enfants prennent la forme « pilule » du site.
 */
export function AuthCard({ title, children, intro }: { title: string; intro?: string; children: React.ReactNode }) {
  const t = useTranslations('auth');
  const tc = useTranslations('common');
  const perks = [t('perkOrders'), t('perkWishlist'), t('perkCheckout')];
  return (
    <div className="container-page flex min-h-dvh flex-col justify-center py-3 sm:py-10 lg:py-12">
      <div className="mx-auto mb-4 hidden w-full max-w-[1080px] sm:block">
        <Link href="/" className="inline-flex items-center gap-1.5 rounded-full py-1.5 pl-2 pr-3.5 text-[13px] font-medium text-stone transition-colors hover:bg-white hover:text-black">
          <ChevronLeft size={16} />
          {tc('backHome')}
        </Link>
      </div>
      <div className="mx-auto grid w-full max-w-[1080px] overflow-hidden rounded-3xl bg-white shadow-[0_24px_60px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.04] sm:rounded-panel lg:grid-cols-[1.05fr_1fr]">
        {/* Panneau de marque */}
        <aside className="relative hidden min-h-[600px] overflow-hidden bg-carbon text-white lg:block">
          <Image src={AUTH_PHOTO} alt="" fill priority sizes="540px" className="object-cover" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(18_18_18/0.15)_0%,rgb(18_18_18/0.35)_45%,rgb(18_18_18/0.9)_100%)]" />
          <div className="relative flex h-full flex-col justify-end p-10 xl:p-12">
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-white/75">{t('asideEyebrow')}</p>
            <p className="mt-3 max-w-sm font-display text-[32px] font-bold leading-[1.12]">{t('asideTitle')}</p>
            <ul className="mt-7 space-y-3">
              {perks.map((p) => (
                <li key={p} className="flex items-center gap-3 text-[15px] text-white/90">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/30">
                    <CheckIcon size={14} />
                  </span>
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* Formulaire */}
        <section
          className={[
            'flex flex-col justify-center px-6 py-6 sm:px-12 sm:py-14 xl:px-16',
            '[&_.label]:mb-2 [&_.label]:text-[13px] [&_.label]:font-semibold [&_.label]:text-black',
            '[&_.field]:h-12 [&_.field]:rounded-full [&_.field]:border-black/10 [&_.field]:bg-snow [&_.field]:pl-5',
            '[&_.has-icon_.field]:pl-12 [&_.field::placeholder]:text-stone/60 [&_.field:focus]:border-carbon [&_.field:focus]:bg-white [&_.field[aria-invalid=true]]:border-danger-soft [&_p[id$=-error]]:pl-5',
            '[&_.btn-primary]:h-12 [&_.btn-primary]:rounded-full [&_.btn-primary]:bg-carbon [&_.btn-primary]:text-[15px] [&_.btn-primary:hover]:bg-graphite',
          ].join(' ')}
        >
          <div className="mx-auto w-full max-w-sm">
            <div className="mb-5 flex justify-center sm:mb-8"><Logo /></div>
            <h1 className="font-display text-[28px] font-bold leading-tight text-black sm:text-[34px]">{title}</h1>
            {intro ? <p className="mt-2.5 hidden text-[15px] leading-6 text-stone sm:block">{intro}</p> : null}
            <div className="mt-5 sm:mt-8">{children}</div>
          </div>
        </section>
      </div>
      <p className="mx-auto mt-5 hidden items-center gap-2 text-xs text-stone sm:flex">
        <ShieldIcon size={16} />
        {t('secure')}
      </p>
    </div>
  );
}
