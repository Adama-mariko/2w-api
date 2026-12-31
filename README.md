# 2W API

Cloud Functions Firebase pour 2W, le paiement par QR code de World-Wallet (V1, paiements simulés).

Le projet compte trois dépôts :

| Dépôt | Rôle |
| --- | --- |
| **2w-api** | Cloud Functions Firebase (TypeScript), règles Firestore et Storage |
| **2w-app** | Application Android Flutter, côté client et marchand |
| **2w-admin** | Tableau de bord web SvelteKit pour World-Wallet |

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

## Code

Le plan des fonctions et des règles métier est dans `PLAN.md` du dossier local `2w/`.
