import { UserNotFoundException } from "../../exceptions/user/user_not_found.exception"
import { db } from "../../firebase"
import { Collections } from "../../models/collections"
import { generateTemporaryPin, hashPin } from "../../utils/pin"

export type ResetPinResult = { temporaryPin: string }

/**
 * PIN oublié : l'administrateur remet un PIN temporaire à l'utilisateur (WhatsApp, pas de SMS).
 * L'utilisateur est obligé d'en choisir un nouveau à sa prochaine connexion. Le compteur d'essais
 * et le blocage de 15 minutes sont remis à zéro. Le PIN temporaire n'est renvoyé qu'une fois.
 */
export default class ResetPinService {
  async call(userUid: string): Promise<ResetPinResult> {
    const userRef = db.collection(Collections.users).doc(userUid)
    if (!(await userRef.get()).exists) throw new UserNotFoundException()

    const temporaryPin = generateTemporaryPin()
    const pinHash = await hashPin(temporaryPin)

    const batch = db.batch()
    batch.update(db.collection(Collections.secrets).doc(userUid), {
      pinHash,
      pinAttempts: 0,
      lockedUntil: null,
    })
    batch.update(userRef, { mustChangePin: true })
    await batch.commit()

    return { temporaryPin }
  }
}
