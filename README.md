# 2W API

Cloud Functions Firebase pour 2W, le paiement par QR code de World-Wallet (V1, paiements simulés).

Le projet compte trois dépôts :

| Dépôt        | Rôle                                                               |
| ------------ | ------------------------------------------------------------------ |
| **2w-api**   | Cloud Functions Firebase (TypeScript), règles Firestore et Storage |
| **2w-app**   | Application Android Flutter, côté client et marchand               |
| **2w-admin** | Tableau de bord web SvelteKit pour World-Wallet                    |

Cloud Functions Firebase (2e génération, Node.js + TypeScript) qui portent toute la logique de 2W : inscription, PIN, paiement, validation des marchands, recharge, blocage. Elles utilisent Firestore, Auth, Storage et FCM, en région `europe-west1`.

## Lancer

Node.js 22 ou plus, Firebase CLI et Java (pour les émulateurs).

```bash
cd functions
npm install
npm test
firebase emulators:start
```

Le déploiement se fait avec `firebase deploy --only functions`, une fois le projet Firebase de Charles disponible.

## Secrets et déploiement

- **`PIN_PEPPER`** : secret côté serveur mélangé au PIN avant le hachage. Sans lui, un PIN à 4 chiffres se retrouve en quelques secondes si la base est copiée. En local, copiez `functions/.secret.local.example` en `functions/.secret.local`. En production : `firebase functions:secrets:set PIN_PEPPER`. Changer sa valeur invalide tous les PIN existants.
- **Jetons de connexion** : `createCustomToken` demande le rôle IAM « Service Account Token Creator » au compte de service des fonctions (une seule fois, dans la console Google Cloud).
- Les règles Firestore refusent tout par défaut. Aucun client n'écrit un solde.

## Administration

Les actions réservées à l'administrateur sont des fonctions appelables (`topUp`, `resetPin`, `setUserBlocked`, `approveMerchant`, `rejectMerchant`). Elles exigent le rôle `admin` sur le compte connecté.

Une fois par environnement, depuis `functions/` :

```bash
# 1. Créer le compte admin dans Firebase Auth (e-mail + mot de passe), puis lui donner le rôle
node scripts/admin_tools.mjs grant-admin admin@exemple.com
# 2. Créer les plafonds (100 000 FCFA par paiement, 500 000 FCFA par mois)
node scripts/admin_tools.mjs seed-limits
```

Définissez avant `GCLOUD_PROJECT` (et `gcloud auth application-default login` en production). Les plafonds se changent ensuite dans le document `config/limits`.

## Sécurité

**En place et testé** : un client n'écrit jamais dans Firestore ; le PIN est haché (scrypt, sel, poivre `PIN_PEPPER`) et n'est lisible par personne ; 3 PIN faux bloquent 15 minutes, même avec des essais simultanés ; le débit, le crédit et le plafond mensuel sont dans une seule transaction ; une clé d'idempotence évite le double paiement et refuse d'être réutilisée pour un autre montant ou un autre marchand ; les pièces d'identité ne sont lisibles que par l'équipe 2W ; la fonction refuse de hacher un PIN si le secret `PIN_PEPPER` n'est pas déclaré.

**À faire au déploiement** :

- Créer le secret : `firebase functions:secrets:set PIN_PEPPER` (une longue valeur aléatoire, à ne jamais changer ensuite : tous les PIN deviendraient invalides).
- Donner au compte de service des fonctions le rôle « Créateur de jetons du compte de service » (nécessaire à `createCustomToken`).
- Activer **App Check** (Play Integrity) dans l'application, puis `enforceAppCheck: true` sur les fonctions appelables : seule l'application officielle pourra alors les appeler.
- Créer le compte admin avec `scripts/admin_tools.mjs grant-admin`, et lui activer la double authentification Google.

**Limites connues** (inhérentes au choix d'un PIN à 4 chiffres, validé avec le client) : quelqu'un qui connaît un numéro de téléphone peut bloquer ce compte 15 minutes en tapant 3 faux PIN ; un marchand peut renvoyer ses pièces après validation (l'administration ne les relit pas automatiquement) ; la fonction `checkPhone` (étape « numéro » de la connexion) révèle si un numéro a un compte 2W : choix de confort validé avec le client, atténué par App Check une fois activé.

## Code

L'organisation suit celle de jeko-api : `handlers` (fonctions appelables) → `validators` (zod) → `services` (une classe par cas d'usage, méthode `call()`) → `exceptions` de domaine `{ id, message, extras }`.

```bash
cd functions
npm run format:check && npm run lint && npm run typecheck && npm run build && npm test
```
