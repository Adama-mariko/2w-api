import { FieldValue } from "firebase-admin/firestore"
import { USER_CODE_PREFIX } from "../../config"
import { PhoneAlreadyRegisteredException } from "../../exceptions/auth/phone_already_registered.exception"
import { auth, db } from "../../firebase"
import { Collections } from "../../models/collections"
import type { SecretDoc, UserDoc } from "../../models/user"
import { formatCode } from "../../utils/format"
import { hashPin } from "../../utils/pin"
import { takeSequence } from "../common/take_sequence"

export type RegisterParams = { name: string; phone: string; pin: string }
export type RegisterResult = { uid: string; userCode: string; token: string }

export default class RegisterService {
  async call(params: RegisterParams): Promise<RegisterResult> {
    const pinHash = await hashPin(params.pin)
    const userRef = db.collection(Collections.users).doc()
    const uid = userRef.id

    const userCode = await db.runTransaction(async (tx) => {
      const phoneRef = db.collection(Collections.phones).doc(params.phone)
      if ((await tx.get(phoneRef)).exists) throw new PhoneAlreadyRegisteredException()

      const userCode = formatCode(USER_CODE_PREFIX, await takeSequence(tx, "users"))

      const user: Omit<UserDoc, "createdAt"> & { createdAt: FieldValue } = {
        name: params.name,
        phone: params.phone,
        userCode,
        balance: 0,
        blocked: false,
        mustChangePin: false,
        photoPath: null,
        createdAt: FieldValue.serverTimestamp(),
      }
      const secret: SecretDoc = { pinHash, pinAttempts: 0, lockedUntil: null }

      tx.set(userRef, user)
      tx.set(db.collection(Collections.secrets).doc(uid), secret)
      tx.set(phoneRef, { uid })
      return userCode
    })

    const token = await auth.createCustomToken(uid)
    return { uid, userCode, token }
  }
}
