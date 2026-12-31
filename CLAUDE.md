# 2w-api

Lis `../2w/PLAN.md` (règles métier, données, fonctions) avant de coder. Maquettes : `../2w/docs/maquettes/`.

## Architecture (même logique que jeko-api)

```
functions/src/
  index.ts              exporte les fonctions appelables
  config/               région, plafonds par défaut, constantes
  firebase.ts           Firestore, Auth, Storage, Messaging
  models/               types des documents et noms de collections
  validators/<domaine>  schémas zod des entrées
  services/<domaine>/   une classe par cas d'usage, méthode call()
  handlers/<domaine>/   fonctions appelables : auth, validation, appel du service
  exceptions/<domaine>/ exceptions de domaine { id, message, extras }
  utils/                téléphone, PIN, dates, formats
functions/test/{unit,service}
```

- Le handler ne contient pas de logique métier : il valide, appelle `service.call()` et renvoie le résultat.
- Une erreur métier est une exception de domaine avec un `id` stable en snake_case. L'app Flutter s'en sert pour choisir l'écran d'erreur.
- Les montants sont des entiers en FCFA. Aucun solde n'est jamais écrit par un client.

## Vérifier, dans cet ordre

```bash
cd functions
npm run format:check && npm run lint && npm run typecheck && npm run build && npm test
```

`npm test` lance les émulateurs Firestore, Auth et Storage (Java requis).

## Conventions

- Prettier : sans point-virgule, guillemets doubles, 100 colonnes. TypeScript strict.
- Branches `am/<type>/<nom>`, commits Conventional Commits, une pull request par branche.
- Aucun secret dans le dépôt.
