// Outils d'administration, à lancer une seule fois par environnement.
//
//   node scripts/admin_tools.mjs grant-admin admin@exemple.com   donne le rôle admin à un compte
//   node scripts/admin_tools.mjs seed-limits                      crée config/limits (100 000 / 500 000)
//
// En local, démarrez les émulateurs puis exportez FIRESTORE_EMULATOR_HOST et
// FIREBASE_AUTH_EMULATOR_HOST. En production, connectez-vous d'abord avec
// `gcloud auth application-default login` et définissez GCLOUD_PROJECT.
import { applicationDefault, initializeApp } from "firebase-admin/app"
import { getAuth } from "firebase-admin/auth"
import { getFirestore } from "firebase-admin/firestore"

const [command, argument] = process.argv.slice(2)
const projectId = process.env.GCLOUD_PROJECT
if (!projectId) fail("Définissez GCLOUD_PROJECT (identifiant du projet Firebase).")

initializeApp({ projectId, credential: applicationDefault() })

if (command === "grant-admin") {
  if (!argument) fail("Usage : grant-admin <email>")
  const auth = getAuth()
  const user = await auth.getUserByEmail(argument)
  await auth.setCustomUserClaims(user.uid, { admin: true })
  await auth.revokeRefreshTokens(user.uid)
  console.log(`Rôle admin donné à ${argument}. Il doit se reconnecter.`)
} else if (command === "seed-limits") {
  await getFirestore()
    .doc("config/limits")
    .set({ maxPerPayment: 100_000, maxPerMonth: 500_000 }, { merge: true })
  console.log("config/limits créé : 100 000 FCFA par paiement, 500 000 FCFA par mois.")
} else {
  fail("Commandes : grant-admin <email> | seed-limits")
}

function fail(message) {
  console.error(message)
  process.exit(1)
}
