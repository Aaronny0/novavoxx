# Roadmap NOVAVOX

Statuts : ✅ fait · 🟡 en cours/partiel · ⬜ à faire · 🔒 bloqué par une décision ou un compte externe.
Estimations en jours-ingénieur, indicatives.

## Décisions bloquantes (propriétaire)
1. **Langue** : réactiver le français (aujourd'hui `/fr` → `/es`) ou acter ES seul ? (C1)
2. **Commits automatiques de photos** : stopper ou isoler dans une branche dédiée ? (C2)
3. Prestataire de paiement, domaine, VPS Contabo, fournisseur e-mail : **aucun achat/compte** avant validation.
4. Promesse « En stock » : voir AUDIT-COMPLET §6 (avis juridique recommandé).
5. Données légales/fiscales d'autónomo (NIF, adresse) : à fournir et faire vérifier.

## Phase 1 — Inventaire, sauvegarde, audit  ✅/🟡
| Id | Prio | Tâche | État |
|---|---|---|---|
| 1.1 | P0 | Point de restauration (tag, branche, dump DB, patch) | ✅ |
| 1.2 | P0 | Lecture docs/config/schéma, cartographie API | 🟡 (docs + 186 routes ; schéma Prisma lu partiellement) |
| 1.3 | P1 | `ROUTES-MATRIX.md` généré par script | ✅ (statique) |
| 1.4 | P1 | Comparaison variables d'environnement (code/exemple/docs) | ⬜ 0,5 j |

## Phase 2 — Nettoyage et unification de la collecte
| Id | Prio | Tâche | Dépend de | Estim. | État |
|---|---|---|---|---|---|
| 2.1 | P1 | Tableau « logique unique » des scripts de collecte | décision 2 | 1 j | ⬜ |
| 2.2 | P1 | `catalog-ingestion/` : interface connecteur + pipeline + rapport | 2.1 | 5 j | ⬜ |
| 2.3 | P1 | Déduplication avec score et journal | 2.2 | 3 j | ⬜ |
| 2.4 | P2 | Racine propre (fichiers parasites, docs de reprise fusionnés) | 2.1 | 0,5 j | ⬜ |
| 2.5 | P1 | Dépôt : purge `tmp_pack`, puis retrait des images de l'historique | phase 7 | 1 j | ⬜ 🔒 sauvegarde |

## Phase 3 — Cohérence frontend/backend
| Id | Prio | Tâche | Estim. | État |
|---|---|---|---|---|
| 3.1 | P0 | Décision et correction de la langue (C1) puis mise à jour des specs e2e | 0,5–2 j | 🔒 |
| 3.2 | P1 | Sélecteur de produits admin : recherche serveur paginée (`catalog-config.tsx`) | 1 j | ⬜ |
| 3.3 | P1 | Comparaison champ par champ réponses API ⇄ types front (catalogue, panier, commande, admin) | 3 j | ⬜ |
| 3.4 | P2 | Normaliser `nivora` → `novavox` (`.env.example`, préfixe de bases de test) | 0,25 j | ⬜ |

## Phase 4 — E-commerce (stock, commandes, retours)
| 4.1 | P0 | File « à confirmer fournisseur » + séparation affiché/vérifié/physique/réservé | 4 j | ⬜ 🔒 décision 4 |
| 4.2 | P1 | Tests de concurrence (réservations, double vente) | 2 j | ⬜ |
| 4.3 | P1 | Retours/remboursements : parcours complet testé | 2 j | ⬜ |

## Phase 5 — Sécurité, RGPD, conformité
| 5.1 | P0 | ✅ `effect` corrigé · ⬜ audit rôles/permissions, CSRF, rate limit, upload, CORS | 3 j | 🟡 |
| 5.2 | P1 | Export des données + suppression de compte avec anonymisation (conservation des factures) | 3 j | ⬜ |
| 5.3 | P1 | Moteur fiscal par territoire (IVA / IGIC / IPSI), sources officielles citées | 4 j | ⬜ 🔒 avis pro |
| 5.4 | P2 | Avertissement `pg` : relever le message exact, corriger | 0,5 j | ⬜ |

## Phase 6 — Paiements, facturation, e-mails
| 6.1 | P0 | Étude comparative paiement (virement + rapprochement, IBAN virtuels, SEPA DD, prestataires ES) avec sources vérifiées | 2 j | ⬜ |
| 6.2 | P0 | Intégration du prestataire retenu (webhook signé, montant/devise, idempotence) | 4 j | 🔒 compte |
| 6.3 | P1 | Facturation PDF, numérotation, avoirs ; conformité logiciel de facturation (Verifactu) à vérifier | 6 j | 🔒 données légales |
| 6.4 | P0 | E-mails transactionnels : transport SMTP/API, templates FR/ES, SPF/DKIM/DMARC, rebonds | 4 j | 🔒 domaine + fournisseur |

## Phase 7 — Médias, imports, automatisations
| 7.1 | P1 | Stockage objet + téléversement admin (MIME, taille, miniatures) | 4 j | ⬜ |
| 7.2 | P1 | Migration des images avec table de correspondance et contrôle des références | 3 j | ⬜ |
| 7.3 | P2 | Import XLSX / SFTP / API fournisseurs | 3 j | ⬜ |

## Phase 8 — Tests complets
| 8.1 | P0 | Réparer et rejouer les e2e (suite actuelle : 4/12) ; ajouter les 20 scénarios et les cas d'erreur | 5 j | ⬜ |
| 8.2 | P1 | Build complet, tests d'intégration API, responsive, accessibilité | 2 j | ⬜ |

## Phase 9 — Infrastructure Contabo (⚠ pas avant que l'application soit prête)
| 9.1 | P1 | Étude de dimensionnement avec tarifs officiels du jour (aucun achat) | 1 j | ⬜ |
| 9.2 | P1 | Dockerfiles, compose prod, reverse proxy HTTPS, scripts déploiement/sauvegarde/restauration/rollback | 4 j | ⬜ |
| 9.3 | P1 | Propositions de domaine (disponibilité à vérifier chez un registrar) | 0,5 j | ⬜ |

## Phase 10 — Déploiement et ouverture
Voir `PRODUCTION-CHECKLIST.md` (à créer en fin de phase 9). Ouverture seulement quand tous les critères de la mission sont satisfaits ou marqués « bloquant externe ».

## Livrables restant à produire
`ARCHITECTURE.md` (mise à jour de `docs/`), `ENVIRONMENT.md`, `DEPLOYMENT-CONTABO.md`, `SECURITY-AUDIT.md`, `PRODUCTION-CHECKLIST.md`. Déjà produits : `AUDIT-COMPLET.md`, `ROADMAP.md`, `ROUTES-MATRIX.md`, `TEST-REPORT.md`, `CLEANUP-REPORT.md`.
