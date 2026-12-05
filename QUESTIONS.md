# Questions ouvertes

Ces décisions vous reviennent. Elles n'ont pas été tranchées à votre place, et rien n'a été simulé pour les contourner. Répondez directement sous chaque question ; je reprendrai à partir de vos réponses.

## Bloquant avant une mise en production

1. **Prestataire(s) de paiement réel(s).** Lequel : Stripe, Adyen, Mollie, PayPal, Mobile Money… ? Pour quels pays ? L'architecture est prête (voir `docs/PAYMENTS.md`). Aujourd'hui, seul le prestataire `test` existe, et il est refusé en production.
2. **Envoi d'e-mails.** Quel service : SMTP, Postmark, Brevo, SES… ? Avec quelle adresse d'expéditeur ? Aujourd'hui, le transport `log` écrit les e-mails dans les logs, y compris les liens de vérification et de réinitialisation. C'est acceptable en développement uniquement.
3. **Transporteurs.** Faut-il brancher l'API d'un ou plusieurs transporteurs (Colissimo, DHL, Correos…) pour les étiquettes et le suivi automatique ? Aujourd'hui, les expéditions et leurs événements de suivi sont saisis à la main dans le back-office.
4. **Marchés, TVA et devises.** Les marchés FR et ES, leurs taux et leurs zones de livraison viennent du seed de référence. Merci de confirmer :
   - la liste des pays ouverts à la vente ;
   - les taux de TVA ;
   - la gestion de l'OSS ou du guichet unique ;
   - les devises affichées.
5. **Textes légaux.** Mentions légales, CGV, politique de confidentialité, politique de retour : les pages existent (Markdown, éditables dans Back-office → Contenu), mais leur contenu juridique doit venir de vous ou d'un juriste. Le réglage `legal.company` (raison sociale, SIREN, adresse) est à remplir.
6. **Politique de retour.** Délai, frais de retour, catégories exclues. Le réglage `returns.policy` contient une valeur par défaut à valider.

## Fonctionnel

7. **Stockage des médias.** Le back-office référence les images par URL ; il n'y a pas encore de téléversement. Faut-il un stockage objet (S3, R2, Cloudinary…) avec téléversement depuis l'admin ?
8. **Import fournisseurs.** Seul le CSV est accepté. Faut-il aussi lire des fichiers Excel (.xlsx), ou des flux automatiques (FTP, API) ?
9. **Messages de contact.** Ils sont aujourd'hui envoyés par e-mail à `support.contact`, sans stockage en base. Faut-il une boîte de réception dans le back-office ?
10. **RGPD.** Faut-il une suppression de compte en libre-service (avec anonymisation des commandes, qui doivent être conservées pour la comptabilité) et un export des données personnelles ? Aujourd'hui, seule la désactivation existe côté admin.
11. **Images réelles.** Le catalogue de démonstration utilise des illustrations SVG générées (`/demo/*.svg`). Il faudra les photos produit et les visuels de campagne réels.
12. **Réseaux sociaux.** Quels comptes afficher dans le pied de page ? En attendant, le pied de page affiche une mention « bientôt disponible », sans lien.
13. **Langue du back-office.** Il est en français uniquement. Faut-il aussi une version espagnole ?
14. **Devise du catalogue dans l'éditeur produit.** Elle est fixée à EUR, en cohérence avec le réglage `catalog.currency`. Faut-il pouvoir saisir des prix dans une autre devise de base ?

## Technique (à arbitrer, aucun ne bloque le développement)

15. **Sélecteur de produits (collections, promotions).** Le nom des produits n'est résolu que pour les 100 premiers. Au-delà, le sélecteur affiche l'identifiant. À améliorer si le catalogue dépasse quelques centaines de références.
16. **`pnpm audit`** signale une vulnérabilité « high » dans la dépendance `effect`. Elle est tirée par la CLI Prisma, donc présente uniquement en développement et absente du runtime. Faut-il attendre le correctif de Prisma ?
17. **Script d'installation de `@parcel/watcher`** non approuvé (`allowBuilds` dans `pnpm-workspace.yaml`). Le dev fonctionne sans, avec un watcher de repli. Faut-il l'approuver ?
18. **Avertissement de dépréciation `pg`** au démarrage de l'API. Il vient de l'adaptateur Prisma et n'a pas d'impact fonctionnel.
19. **Tests e2e et base de données.** Les tests e2e créent de vraies commandes de test dans la base courante. Faut-il une base e2e dédiée, réinitialisée à chaque exécution ?
20. **Hébergement.** Où déployer (Vercel + Render, un VPS, Scaleway, OVH…) ? Ce choix fixe la procédure exacte et l'outil de sauvegarde (voir `docs/DEPLOYMENT.md`).
