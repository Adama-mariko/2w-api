import { FieldValue } from "firebase-admin/firestore"
import { db } from "../../firebase"
import { Collections } from "../../models/collections"
import { MAX_DEVICES_PER_USER, type DeviceDoc } from "../../models/device"

/**
 * Enregistre ou retire le jeton de notification d'un téléphone. On garde les 5 plus récents :
 * un utilisateur qui change de téléphone ne reçoit pas d'alertes sur l'ancien indéfiniment.
 */
export default class DeviceTokensService {
  async register(uid: string, token: string): Promise<void> {
    const ref = db.collection(Collections.devices).doc(uid)
    await db.runTransaction(async (tx) => {
      const snapshot = await tx.get(ref)
      const current = (snapshot.data() as DeviceDoc | undefined)?.tokens ?? []
      const tokens = [...current.filter((t) => t !== token), token].slice(-MAX_DEVICES_PER_USER)
      tx.set(ref, { tokens })
    })
  }

  async unregister(uid: string, token: string): Promise<void> {
    await db
      .collection(Collections.devices)
      .doc(uid)
      .set({ tokens: FieldValue.arrayRemove(token) }, { merge: true })
  }
}
