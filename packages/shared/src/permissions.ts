/** Catalogue des permissions administratives (principe du moindre privilège). */
export const PERMISSIONS = {
  'dashboard.read': 'Consulter le tableau de bord et les statistiques',
  'catalog.read': 'Consulter le catalogue en administration',
  'catalog.write': 'Créer et modifier produits, variantes, marques, attributs',
  'catalog.publish': 'Publier, dépublier et archiver des produits',
  'categories.write': 'Gérer l’arborescence des catégories',
  'inventory.read': 'Consulter les stocks',
  'inventory.write': 'Ajuster les stocks',
  'suppliers.write': 'Gérer fournisseurs et sources d’approvisionnement',
  'imports.write': 'Importer et valider des catalogues',
  'orders.read': 'Consulter les commandes',
  'orders.write': 'Modifier statuts, expéditions et notes des commandes',
  'orders.refund': 'Effectuer des remboursements',
  'returns.write': 'Traiter les retours',
  'customers.read': 'Consulter les clients',
  'customers.write': 'Modifier ou suspendre des clients',
  'promotions.write': 'Gérer les promotions',
  'content.write': 'Gérer campagnes, sections d’accueil, annonces et pages',
  'reviews.moderate': 'Modérer et répondre aux avis',
  'translations.write': 'Gérer les traductions et synonymes de recherche',
  'settings.write': 'Configurer marchés, devises, taxes, livraison',
  'admins.manage': 'Gérer administrateurs, rôles et permissions',
  'audit.read': 'Consulter le journal d’activité',
} as const;

export type PermissionKey = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as PermissionKey[];

/** Rôles initiaux (configurables ensuite en administration). */
export const DEFAULT_ROLES: Record<string, { name: string; permissions: PermissionKey[] }> = {
  owner: { name: 'Propriétaire', permissions: ALL_PERMISSIONS },
  admin: {
    name: 'Administrateur général',
    permissions: ALL_PERMISSIONS.filter((p) => p !== 'admins.manage'),
  },
  catalog_manager: {
    name: 'Gestionnaire catalogue',
    permissions: ['dashboard.read', 'catalog.read', 'catalog.write', 'catalog.publish', 'categories.write', 'imports.write', 'suppliers.write', 'translations.write', 'inventory.read'],
  },
  order_manager: {
    name: 'Gestionnaire commandes',
    permissions: ['dashboard.read', 'orders.read', 'orders.write', 'orders.refund', 'returns.write', 'customers.read', 'catalog.read'],
  },
  stock_manager: {
    name: 'Gestionnaire stock',
    permissions: ['dashboard.read', 'catalog.read', 'inventory.read', 'inventory.write', 'suppliers.write'],
  },
  content_manager: {
    name: 'Gestionnaire contenu',
    permissions: ['dashboard.read', 'catalog.read', 'content.write', 'promotions.write', 'reviews.moderate', 'translations.write'],
  },
};
