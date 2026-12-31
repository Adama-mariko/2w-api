import { db } from "../../firebase"
import { Collections } from "../../models/collections"

export type CheckPhoneParams = { phone: string }
export type CheckPhoneResult = { exists: boolean }

/**
 * Dit si un numéro a un compte 2W. Sert à l'étape « numéro » de la connexion : l'app peut alors
 * proposer « Créer mon compte » au lieu de faire saisir un PIN pour rien.
 *
 * Contrepartie assumée : on peut tester des numéros pour savoir qui a un compte. Le PIN, lui, reste
 * protégé (3 essais puis blocage de 15 min). App Check limite l'usage à l'app officielle (voir README).
 */
export default class CheckPhoneService {
  async call(params: CheckPhoneParams): Promise<CheckPhoneResult> {
    const snap = await db.collection(Collections.phones).doc(params.phone).get()
    return { exists: snap.exists }
  }
}
