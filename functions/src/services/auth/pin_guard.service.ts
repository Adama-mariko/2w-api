import { Timestamp } from "firebase-admin/firestore"
import { PIN_LOCK_MINUTES, PIN_MAX_ATTEMPTS } from "../../config"
import { AccountBlockedException } from "../../exceptions/auth/account_blocked.exception"
import { AccountLockedException } from "../../exceptions/auth/account_locked.exception"
import { InvalidCredentialsException } from "../../exceptions/auth/invalid_credentials.exception"
import { PinIncorrectException } from "../../exceptions/auth/pin_incorrect.exception"
import { db } from "../../firebase"
import { Collections } from "../../models/collections"
import type { SecretDoc, UserDoc } from "../../models/user"
import { verifyPin } from "../../utils/pin"

type Outcome =
  | { kind: "ok"; user: UserDoc }
  | { kind: "missing" }
  | { kind: "blocked" }
  | { kind: "locked"; lockedUntil: number }
  | { kind: "wrong"; attemptsLeft: number }

/**
 * Vérifie le PIN d'un utilisateur et tient le compteur d'essais : 3 PIN faux bloquent le compte
 * 15 minutes. Utilisé par la connexion, le changement de PIN et le paiement.
 *
 * Le compteur est mis à jour dans la transaction puis l'exception est levée APRÈS le commit,
 * pour que l'échec soit bien enregistré.
 */
export default class PinGuardService {
  async call(uid: string, pin: string): Promise<UserDoc> {
    const outcome = await db.runTransaction<Outcome>(async (tx) => {
      const userRef = db.collection(Collections.users).doc(uid)
      const secretRef = db.collection(Collections.secrets).doc(uid)
      const [userSnap, secretSnap] = await Promise.all([tx.get(userRef), tx.get(secretRef)])
      if (!userSnap.exists || !secretSnap.exists) return { kind: "missing" }

      const user = userSnap.data() as UserDoc
      const secret = secretSnap.data() as SecretDoc
      if (user.blocked) return { kind: "blocked" }

      const now = Date.now()
      if (secret.lockedUntil && secret.lockedUntil.toMillis() > now) {
        return { kind: "locked", lockedUntil: secret.lockedUntil.toMillis() }
      }

      if (await verifyPin(pin, secret.pinHash)) {
        if (secret.pinAttempts > 0) tx.update(secretRef, { pinAttempts: 0 })
        return { kind: "ok", user }
      }

      const attempts = secret.pinAttempts + 1
      if (attempts >= PIN_MAX_ATTEMPTS) {
        const lockedUntil = now + PIN_LOCK_MINUTES * 60_000
        tx.update(secretRef, { pinAttempts: 0, lockedUntil: Timestamp.fromMillis(lockedUntil) })
        return { kind: "locked", lockedUntil }
      }

      tx.update(secretRef, { pinAttempts: attempts })
      return { kind: "wrong", attemptsLeft: PIN_MAX_ATTEMPTS - attempts }
    })

    switch (outcome.kind) {
      case "ok":
        return outcome.user
      case "missing":
        throw new InvalidCredentialsException()
      case "blocked":
        throw new AccountBlockedException()
      case "locked":
        throw new AccountLockedException(outcome.lockedUntil)
      case "wrong":
        throw new PinIncorrectException(outcome.attemptsLeft)
    }
  }
}
