# 2W API

Cloud Functions Firebase (2e génération, Node.js + TypeScript) qui portent toute la logique de 2W : inscription, PIN, paiement, validation des marchands, recharge, blocage. Elles utilisent Firestore, Auth, Storage et FCM, en région `europe-west1`.

Part of 2W, paiement par QR code. Start with [2w](../2w), which presents the project.
L'application est dans `2w-app` et le tableau de bord dans `2w-admin`.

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

Le plan des fonctions et des règles métier est dans [PLAN.md](../2w/PLAN.md).
