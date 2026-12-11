import { defineRouting } from 'next-intl/routing';
import { DEFAULT_LOCALE } from '@novavox/shared';

/**
 * URLs localisées (SEO). Les clés sont les chemins internes (dossiers de `app/[locale]`),
 * les valeurs les chemins publics par langue. Ajouter une langue = ajouter une colonne ici + un fichier de messages.
 */
export const routing = defineRouting({
  // La boutique est publiée en espagnol uniquement (anciennes adresses /fr redirigées dans next.config.ts).
  locales: [DEFAULT_LOCALE],
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: 'always',
  // L'adresse sans langue ouvre toujours l'espagnol, quelle que soit la langue du navigateur.
  localeDetection: false,
  localeCookie: { name: 'NEXT_LOCALE', maxAge: 60 * 60 * 24 * 365 },
  pathnames: {
    '/': '/',
    '/category/[slug]': { fr: '/categorie/[slug]', es: '/categoria/[slug]' },
    '/product/[slug]': { fr: '/produit/[slug]', es: '/producto/[slug]' },
    '/search': { fr: '/recherche', es: '/buscar' },
    '/collection/[slug]': { fr: '/collection/[slug]', es: '/coleccion/[slug]' },
    '/promotions': { fr: '/promotions', es: '/ofertas' },
    '/new': { fr: '/nouveautes', es: '/novedades' },
    '/best-sellers': { fr: '/meilleures-ventes', es: '/mas-vendidos' },
    '/compare': { fr: '/comparateur', es: '/comparador' },
    '/wishlist': { fr: '/favoris', es: '/favoritos' },
    '/cart': { fr: '/panier', es: '/carrito' },
    '/checkout': { fr: '/commande', es: '/pedido' },
    '/test-payment': '/test-payment',
    '/payment-result': '/payment-result',
    '/order/[number]': { fr: '/suivi/[number]', es: '/seguimiento/[number]' },
    '/page/[slug]': { fr: '/page/[slug]', es: '/pagina/[slug]' },
    '/contact': { fr: '/contact', es: '/contacto' },
    '/news': { fr: '/actualites', es: '/noticias' },
    '/news/[slug]': { fr: '/actualites/[slug]', es: '/noticias/[slug]' },
    '/login': { fr: '/connexion', es: '/iniciar-sesion' },
    '/register': { fr: '/inscription', es: '/registro' },
    '/forgot-password': { fr: '/mot-de-passe-oublie', es: '/recuperar-contrasena' },
    '/reset-password': { fr: '/reinitialiser-mot-de-passe', es: '/restablecer-contrasena' },
    '/verify-email': { fr: '/verifier-email', es: '/verificar-email' },
    '/account': { fr: '/compte', es: '/cuenta' },
    '/account/orders': { fr: '/compte/commandes', es: '/cuenta/pedidos' },
    '/account/orders/[number]': { fr: '/compte/commandes/[number]', es: '/cuenta/pedidos/[number]' },
    '/account/profile': { fr: '/compte/profil', es: '/cuenta/perfil' },
    '/account/addresses': { fr: '/compte/adresses', es: '/cuenta/direcciones' },
    '/account/security': { fr: '/compte/securite', es: '/cuenta/seguridad' },
    '/account/reviews': { fr: '/compte/avis', es: '/cuenta/opiniones' },
    '/account/returns': { fr: '/compte/retours', es: '/cuenta/devoluciones' },
    '/account/notifications': { fr: '/compte/notifications', es: '/cuenta/notificaciones' },
    '/account/history': { fr: '/compte/historique', es: '/cuenta/historial' },
  },
});

export type AppPathname = keyof typeof routing.pathnames;
