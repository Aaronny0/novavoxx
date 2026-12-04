# Paiements

## Principe

1. Au checkout, le serveur recalcule la commande, la crée au statut `PENDING_PAYMENT` et réserve le stock.
2. Il crée ensuite un `Payment` auprès du prestataire choisi (`createPayment`).
3. Le client est redirigé vers la page du prestataire, puis revient sur `/payment-result`. Ce retour ne confirme **rien** : la page interroge le serveur pour connaître le statut.
4. Seul un **webhook signé**, reçu sur `POST /api/v1/payments/webhooks/:provider`, peut faire passer un paiement à `SUCCEEDED`.
   - L'identifiant d'événement est stocké, ce qui rend le traitement idempotent.
   - Le montant et la devise reçus sont comparés à ceux du paiement.
5. Une fois le paiement confirmé, la commande passe à `PAID` et la réservation de stock devient une vente (`SALE`). Un échec ou un abandon libère la réservation.

Les remboursements sont déclenchés depuis le back-office (commande → paiements) via `refund()`. Ils sont plafonnés au montant encore remboursable.

## Prestataire `test`

- Fourni pour le développement et la préproduction. La page `/test-payment` permet de simuler un paiement accepté, un refus ou un abandon.
- La simulation (`POST /payments/test/simulate`) produit un vrai webhook signé avec `PAYMENT_TEST_WEBHOOK_SECRET`. C'est donc exactement le même chemin qu'en production.
- **L'API refuse de démarrer** si `NODE_ENV=production` et que `PAYMENT_PROVIDERS` contient `test`.

## Ajouter un prestataire réel

1. Implémenter `PaymentProvider` (`apps/api/src/modules/payments/payment-provider.ts`) :
   - `createPayment` : crée la session de paiement et renvoie `redirectUrl` ;
   - `parseWebhook` : **vérifie la signature et l'horodatage**, et lève une erreur si l'événement est invalide ;
   - `refund`.
2. L'enregistrer dans le module `payments` et l'ajouter à `PAYMENT_PROVIDERS`.
3. Déclarer ses moyens de paiement dans le réglage `payments.methods` (back-office → Réglages).
4. Configurer chez le prestataire l'URL de webhook `https://<api>/api/v1/payments/webhooks/<clé>`.

Aucun prestataire réel n'est branché pour l'instant : le choix appartient au propriétaire (voir QUESTIONS.md).
