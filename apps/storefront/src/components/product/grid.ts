/**
 * Colonnes des grilles produit, définies une seule fois. Le conteneur parent porte `@container` :
 * 2 colonnes sur mobile, 3 dès 768 px, puis 4, 5 et 6 selon la largeur réellement disponible
 * (avec ou sans colonne de filtres ou menu de compte).
 */
export const PRODUCT_GRID = 'grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 @[56rem]:grid-cols-4 @[64rem]:grid-cols-5 @[80rem]:grid-cols-6';

/** Mêmes paliers pour la grille de deux lignes ; les classes sont écrites en entier pour que Tailwind les détecte. */
export const PRODUCT_BREAKPOINTS = [
  { cols: 2, show: 'flex', hide: 'hidden' },
  { cols: 3, show: 'md:flex', hide: 'md:hidden' },
  { cols: 4, show: '@[56rem]:flex', hide: '@[56rem]:hidden' },
  { cols: 5, show: '@[64rem]:flex', hide: '@[64rem]:hidden' },
  { cols: 6, show: '@[80rem]:flex', hide: '@[80rem]:hidden' },
] as const;

/** Largeurs d'image correspondant aux colonnes ci-dessus. */
export const PRODUCT_IMAGE_SIZES = '(min-width:1280px) 280px, (min-width:1024px) 240px, (min-width:768px) 33vw, 50vw';
