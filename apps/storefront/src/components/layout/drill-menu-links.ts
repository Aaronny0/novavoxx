import { BagIcon, CompareIcon, HeartIcon, MailIcon, StarIcon, TruckIcon, UserIcon } from '@/components/ui/icons';
import { TagIcon } from './drill-menu-icons';

/**
 * Liens secondaires affichés sous les rayons dans le menu mobile.
 * Pour en ajouter un : un chemin de i18n/routing.ts, une clé de traduction et une icône.
 */
export const DRILL_MENU_LINKS = [
  { href: '/account', labelKey: 'header.account', Icon: UserIcon },
  { href: '/account/orders', labelKey: 'account.orders', Icon: TruckIcon },
  { href: '/wishlist', labelKey: 'header.wishlist', Icon: HeartIcon },
  { href: '/new', labelKey: 'nav.new', Icon: StarIcon },
  { href: '/best-sellers', labelKey: 'nav.bestSellers', Icon: BagIcon },
  { href: '/promotions', labelKey: 'nav.promotions', Icon: TagIcon },
  { href: '/compare', labelKey: 'nav.compare', Icon: CompareIcon },
  { href: '/contact', labelKey: 'footer.contact', Icon: MailIcon },
] as const;
