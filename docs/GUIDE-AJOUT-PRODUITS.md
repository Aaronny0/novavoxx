# Ajouter des produits dans NOVAVOX

Ce guide explique comment remplir la base avec de vrais articles, par exemple à partir d'un scraping. La section 7 est un prompt prêt à copier dans un assistant IA.

## 1. Les règles à respecter

- **Ne jamais écrire directement en SQL** dans les tables `products`, `product_variants`, etc. Il faut passer par l'**API d'administration**, qui fait ce qu'un `INSERT` ne fait pas :
  - valide chaque champ ;
  - génère les slugs (adresses des pages) ;
  - calcule le texte de recherche ;
  - crée la ligne de stock ;
  - écrit le journal d'audit.
- **Montants en centimes d'euro, TTC**, en nombres entiers : `129,90 €` s'écrit `12990`.
- **Deux langues** : français (`fr`) et espagnol (`es`). Un produit sans traduction espagnole peut être créé, mais **pas publié**.
- **Un produit est d'abord créé en brouillon** (`DRAFT`), puis publié par un appel séparé. La publication est refusée s'il manque :
  - la traduction `fr` ou `es` ;
  - une variante publiée avec un prix supérieur à 0 ;
  - une image ;
  - un attribut obligatoire de la catégorie ;
  - ou si la catégorie est inactive.
- **Les images** : la boutique les affiche avec `next/image`, qui **refuse les domaines non déclarés**. Une URL d'image prise sur un autre site ne s'affichera pas. Il faut télécharger les images dans `apps/storefront/public/media/products/<reference>/1.jpg`, `2.jpg`, etc., puis les référencer par `"/media/products/<reference>/1.jpg"`.

## 2. Scraping : précautions

- Respecter le `robots.txt` et les conditions d'utilisation du site source. Limiter le débit (au plus une requête par seconde) et s'identifier honnêtement dans le `User-Agent`.
- Les **textes et photos** des fiches produits sont protégés par le droit d'auteur. Pour un mémoire :
  - reformuler les descriptions au lieu de les copier ;
  - préférer des photos libres de droits (Unsplash, Pexels) ou celles du fabricant quand leur licence le permet ;
  - citer les sources dans le mémoire.
- Les **données factuelles** (nom du produit, marque, caractéristiques techniques, prix indicatif) posent beaucoup moins de problèmes.
- Ne jamais collecter de données personnelles (avis signés, noms de vendeurs, etc.).

## 3. Préparer la base

```powershell
pnpm db:deploy        # applique les migrations
pnpm db:seed:demo     # rôles, marchés FR/ES, TVA, livraison, catégories, attributs + produits de démo
pnpm dev:api          # API sur http://localhost:4000/api/v1
```

Les **catégories, attributs, marchés et modes de livraison** viennent du seed de démonstration. Les produits de démo sont marqués `isDemo` et affichent un badge « Démo ». On pourra les archiver depuis le back-office quand le vrai catalogue sera assez fourni.

Le compte propriétaire est créé par le seed. Son mot de passe est dans `.seed-credentials.local`, à la racine du projet. Ne jamais commiter ce fichier ni recopier ce mot de passe.

## 4. Ordre de création

| Étape | Appel | Remarque |
|---|---|---|
| 1. Connexion | `POST /api/v1/auth/login` `{ email, password }` | Pose les cookies de session. |
| 2. Catégories | `GET /api/v1/admin/categories` | Réutiliser les codes existants (`laptops`, `smartphones`, `shoes`…). En créer une seulement si besoin : `POST /admin/categories`. |
| 3. Attributs | `GET /api/v1/admin/attributes` | Donne les `id` des attributs et de leurs options (couleur, taille…). |
| 4. Marques | `GET /api/v1/admin/brands`, sinon `POST /admin/brands` `{ name, slug }` | `slug` en minuscules et tirets : `"apple"`, `"de-longhi"`. |
| 5. Produit | `POST /api/v1/admin/products` | Crée le produit **en brouillon**. Renvoie son `id`. |
| 6. Stock | `POST /api/v1/admin/inventory/adjust` `{ variantId, delta, type: "RECEIPT" }` | Un appel par variante. Les `id` des variantes : `GET /admin/products/:id`. |
| 7. Publication | `POST /api/v1/admin/products/:id/publish` | Renvoie 422 avec la liste de ce qui manque. |

**Chaque requête d'écriture doit porter** :
- l'en-tête `Origin: http://localhost:3000`, sinon la protection CSRF la refuse ;
- l'en-tête `Content-Type: application/json` ;
- les cookies reçus à la connexion.

Les références (`categoryId`, `brandId`, `attributeId`, `optionId`) sont des **UUID**, pas des codes. On les récupère avec les `GET` ci-dessus, puis on fait la correspondance code → id dans le script.

## 5. Tous les champs d'un produit (`POST /admin/products`)

### Produit

| Champ | Obligatoire | Format | Exemple / remarque |
|---|---|---|---|
| `reference` | oui | texte, 60 car. max, **unique** | `"NV-LAP-0001"`. Référence interne stable, utile pour ne pas importer deux fois le même article. |
| `categoryId` | oui | UUID | La catégorie la plus précise (`laptops` plutôt que `electronics`). |
| `brandId` | non | UUID ou `null` | Marque créée à l'étape 4. |
| `fulfillmentMode` | non | `STOCKED` (défaut), `MADE_TO_ORDER`, `DROPSHIP`, `HYBRID` | Laisser `STOCKED`, sauf produit fabriqué à la commande ou expédié par le fournisseur. |
| `taxCategory` | non | texte, défaut `"standard"` | Seul le taux `standard` existe (20 % FR, 21 % ES). |
| `translations` | oui | liste, 1 entrée par langue | Voir ci-dessous. Mettre `fr` **et** `es` pour pouvoir publier. |
| `attributes` | non | liste | Caractéristiques du produit, voir ci-dessous. |
| `variants` | oui | liste, de 1 à 200 | Au moins une variante, même pour un produit simple. |
| `images` | non (oui pour publier) | liste, 40 max | La première image est l'image principale. |

### Traductions (`translations[]`)

| Champ | Obligatoire | Limite | Remarque |
|---|---|---|---|
| `locale` | oui | `"fr"` ou `"es"` | |
| `name` | oui | 200 car. | Nom affiché. |
| `slug` | non | 160 car., `a-z0-9` et tirets | Généré à partir du nom si absent (conseillé). |
| `shortDescription` | non | 600 car. | Accroche sous le titre. |
| `description` | non | 20 000 car. | Description complète, en Markdown. |
| `seoTitle` | non | 70 car. | Titre pour Google. |
| `seoDescription` | non | 170 car. | Résumé pour Google. |

### Caractéristiques (`attributes[]`)

Seuls les attributs **rattachés à la catégorie** du produit (ou à ses catégories parentes) s'appliquent. Certains sont **obligatoires** pour publier : par exemple `processor` pour `laptops`. Remplir **un seul** champ de valeur, selon le type de l'attribut :

| Type de l'attribut | Champ à remplir | Exemple |
|---|---|---|
| `OPTION` / `MULTI_OPTION` | `optionIds: [uuid]` | Processeur, matière |
| `MEASURE` / `NUMBER` | `valueNumber: 16` | RAM en Go, taille d'écran en pouces : le chiffre seul, l'unité est portée par l'attribut |
| `BOOLEAN` | `valueBoolean: true` | Sans fil |
| `TEXT` | `valueText` ou `valueI18n: { fr, es }` | Texte libre |
| `DATE` | `valueDate: "2026-09-01"` | |

Les attributs « axes de variante » (`isVariantAxis` : couleur, taille, pointure, stockage) **ne vont pas ici**, mais dans `variants[].axes`.

### Variantes (`variants[]`)

Une variante est une version achetable du produit (une couleur, une taille…). Un produit simple a une seule variante.

| Champ | Obligatoire | Format | Remarque |
|---|---|---|---|
| `sku` | oui | texte, 80 car., **unique dans tout le catalogue** | `"NV-LAP-0001-512"` |
| `priceAmount` | oui | entier ≥ 0, centimes TTC | `129990` = 1 299,90 €. Doit être > 0 pour publier. |
| `weightGrams` | non | entier | Poids réel en grammes. |
| `isDefault` | non | booléen | **Une seule** variante par défaut. Si aucune ne l'est, c'est la première. |
| `status` | non | `PUBLISHED` (défaut), `DRAFT`, `ARCHIVED` | |
| `fulfillmentMode` | non | comme le produit | Seulement si différent du produit. |
| `alertThreshold` | non | entier | Seuil d'alerte de stock bas (5 par défaut). |
| `axes` | non | `[{ attributeId, optionId }]` | Ce qui distingue la variante : `stockage = 512`, `couleur = graphite`. |

Le **stock ne se met pas ici** : il se règle après création (étape 6).

### Images (`images[]`)

| Champ | Obligatoire | Remarque |
|---|---|---|
| `url` | oui | `"/media/products/NV-LAP-0001/1.jpg"` (fichier dans `apps/storefront/public/media/...`). |
| `alt` | non | `{ "fr": "…", "es": "…" }`, 500 car. Décrit l'image pour l'accessibilité : à remplir. |
| `variantSku` | non | Le `sku` de la variante que montre l'image (par exemple la photo de la couleur graphite). |
| `kind` | non | `"image"` (défaut) ou `"video"`. |

## 6. Exemple complet

Un ordinateur portable en deux versions de stockage. Les `<…>` sont les UUID récupérés aux étapes 2 à 4.

```json
{
  "reference": "NV-LAP-0001",
  "categoryId": "<id de la catégorie laptops>",
  "brandId": "<id de la marque>",
  "fulfillmentMode": "STOCKED",
  "taxCategory": "standard",
  "translations": [
    {
      "locale": "fr",
      "name": "Ultrabook Aurora 14",
      "shortDescription": "14 pouces, 1,3 kg, jusqu'à 12 h d'autonomie.",
      "description": "Un ultraportable léger pour le travail et les études.\n\n- Écran 14\" 2,8K\n- 16 Go de RAM\n- Recharge rapide USB-C",
      "seoTitle": "Ultrabook Aurora 14 – léger et endurant",
      "seoDescription": "Ultrabook 14 pouces de 1,3 kg avec 16 Go de RAM et 12 h d'autonomie. Livraison rapide en France et en Espagne."
    },
    {
      "locale": "es",
      "name": "Ultrabook Aurora 14",
      "shortDescription": "14 pulgadas, 1,3 kg, hasta 12 h de autonomía.",
      "description": "Un ultraportátil ligero para el trabajo y los estudios.\n\n- Pantalla 14\" 2,8K\n- 16 GB de RAM\n- Carga rápida USB-C",
      "seoTitle": "Ultrabook Aurora 14 – ligero y duradero",
      "seoDescription": "Ultrabook de 14 pulgadas y 1,3 kg con 16 GB de RAM y 12 h de autonomía. Envío rápido a Francia y España."
    }
  ],
  "attributes": [
    { "attributeId": "<id processor>", "optionIds": ["<id option n7>"] },
    { "attributeId": "<id ram>", "valueNumber": 16 },
    { "attributeId": "<id screen_size>", "valueNumber": 14 },
    { "attributeId": "<id battery_hours>", "valueNumber": 12 },
    { "attributeId": "<id weight_kg>", "valueNumber": 1.3 }
  ],
  "variants": [
    {
      "sku": "NV-LAP-0001-256",
      "priceAmount": 99990,
      "weightGrams": 1300,
      "isDefault": true,
      "axes": [{ "attributeId": "<id storage>", "optionId": "<id option 256>" }]
    },
    {
      "sku": "NV-LAP-0001-512",
      "priceAmount": 119990,
      "weightGrams": 1300,
      "axes": [{ "attributeId": "<id storage>", "optionId": "<id option 512>" }]
    }
  ],
  "images": [
    { "url": "/media/products/NV-LAP-0001/1.jpg", "alt": { "fr": "Ultrabook Aurora 14 ouvert, vu de face", "es": "Ultrabook Aurora 14 abierto, vista frontal" } },
    { "url": "/media/products/NV-LAP-0001/2.jpg", "alt": { "fr": "Profil de l'Ultrabook Aurora 14 fermé", "es": "Perfil del Ultrabook Aurora 14 cerrado" } }
  ]
}
```

Puis, pour chaque variante : `POST /admin/inventory/adjust` avec `{ "variantId": "<id>", "delta": 25, "type": "RECEIPT", "note": "Stock initial" }`. Enfin : `POST /admin/products/<id>/publish`.

### Script minimal (Node 22, sans dépendance)

```js
// node scripts/push-product.mjs  (lit l'e-mail et le mot de passe dans les variables NV_EMAIL / NV_PASSWORD)
const API = 'http://localhost:4000/api/v1';
const ORIGIN = 'http://localhost:3000';
let cookie = '';

async function call(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, Cookie: cookie },
    body: body ? JSON.stringify(body) : undefined,
  });
  const set = res.headers.getSetCookie();
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  const data = res.status === 204 ? null : await res.json();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${JSON.stringify(data)}`);
  return data;
}

await call('POST', '/auth/login', { email: process.env.NV_EMAIL, password: process.env.NV_PASSWORD });
const categories = await call('GET', '/admin/categories');
const attributes = await call('GET', '/admin/attributes');
const cat = (code) => categories.find((c) => c.code === code).id;
const attr = (code) => attributes.find((a) => a.code === code);
const opt = (code, optionCode) => attr(code).options.find((o) => o.code === optionCode).id;

const product = await call('POST', '/admin/products', {
  reference: 'NV-LAP-0001',
  categoryId: cat('laptops'),
  translations: [/* … comme dans l'exemple … */],
  attributes: [{ attributeId: attr('processor').id, optionIds: [opt('processor', 'n7')] }],
  variants: [{ sku: 'NV-LAP-0001-256', priceAmount: 99990, isDefault: true, axes: [{ attributeId: attr('storage').id, optionId: opt('storage', '256') }] }],
  images: [{ url: '/media/products/NV-LAP-0001/1.jpg' }],
});
const full = await call('GET', `/admin/products/${product.id}`);
for (const v of full.variants) await call('POST', '/admin/inventory/adjust', { variantId: v.id, delta: 25, type: 'RECEIPT', note: 'Stock initial' });
await call('POST', `/admin/products/${product.id}/publish`);
```

En cas d'erreur, l'API renvoie un JSON `{ code, message, details }`. Une erreur de validation renvoie un **422** avec `details: [{ path, message }]`, qui indique le champ fautif. Un `reference` ou un `sku` déjà utilisé renvoie un **409**.

## 7. Prompt pour l'assistant IA

> Je remplis le catalogue de la boutique e-commerce NOVAVOX (projet de mémoire). La boutique est bilingue français/espagnol, les montants sont en centimes d'euro TTC. Écris un scraper qui produit, pour chaque article, un objet JSON au format exact du fichier `docs/GUIDE-AJOUT-PRODUITS.md` (sections 5 et 6), puis un script Node qui l'envoie à l'API d'administration en suivant l'ordre de la section 4. Ne jamais écrire en SQL.
>
> Règles :
> - `reference` stable et unique par article (par exemple un préfixe + l'identifiant de la page source), `sku` unique par variante.
> - Prix convertis en centimes entiers TTC (`129,90 €` → `12990`), jamais 0.
> - Traductions `fr` **et** `es` : traduire et **reformuler** le texte source (pas de copie mot pour mot), 600 caractères max pour `shortDescription`, 70 pour `seoTitle`, 170 pour `seoDescription`.
> - Choisir la catégorie la plus précise parmi les codes de `GET /admin/categories`. Remplir les attributs de la catégorie avec le bon champ selon leur type, en résolvant codes → UUID. Mettre couleur, taille, pointure ou stockage dans `variants[].axes`, pas dans `attributes`.
> - Une seule variante `isDefault: true`.
> - Télécharger les images dans `apps/storefront/public/media/products/<reference>/` (1.jpg, 2.jpg…) et les référencer par chemin local. Écrire un texte `alt` fr/es qui décrit l'image.
> - Respecter `robots.txt`, au plus une requête par seconde, aucune donnée personnelle.
> - Réessayer sans doublon : si l'API renvoie 409 sur `reference`, passer à l'article suivant. Journaliser les 422 avec leurs `details`.
> - Créer en brouillon, ajouter le stock, puis publier. Lister à la fin les produits que la publication a refusés, avec la raison.
