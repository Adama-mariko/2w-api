import { InvalidCredentialsException } from "../../exceptions/auth/invalid_credentials.exception"
import { auth, db } from "../../firebase"
import { Collections } from "../../models/collections"
import { burnPinVerification } from "../../utils/pin"
import PinGuardService from "./pin_guard.service"

export type LoginParams = { phone: string; pin: string }
export type LoginResult = { uid: string; token: string; mustChangePin: boolean }

export default class LoginService {
  constructor(private readonly pinGuard = new PinGuardService()) {}

  async call(params: LoginParams): Promise<LoginResult> {
    const phoneSnap = await db.collection(Collections.phones).doc(params.phone).get()
    if (!phoneSnap.exists) {
      await burnPinVerification(params.pin)
      throw new InvalidCredentialsException()
    }

    const { uid } = phoneSnap.data() as { uid: string }
    const user = await this.pinGuard.call(uid, params.pin)
    const token = await auth.createCustomToken(uid)
    return { uid, token, mustChangePin: user.mustChangePin }
  }
}
