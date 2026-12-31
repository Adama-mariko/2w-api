import { NewPinSameAsCurrentException } from "../../exceptions/auth/new_pin_same_as_current.exception"
import { db } from "../../firebase"
import { Collections } from "../../models/collections"
import { hashPin } from "../../utils/pin"
import PinGuardService from "./pin_guard.service"

export type ChangePinParams = { uid: string; currentPin: string; newPin: string }

export default class ChangePinService {
  constructor(private readonly pinGuard = new PinGuardService()) {}

  async call(params: ChangePinParams): Promise<void> {
    await this.pinGuard.call(params.uid, params.currentPin)
    if (params.currentPin === params.newPin) throw new NewPinSameAsCurrentException()

    const pinHash = await hashPin(params.newPin)
    const batch = db.batch()
    batch.update(db.collection(Collections.secrets).doc(params.uid), { pinHash })
    batch.update(db.collection(Collections.users).doc(params.uid), { mustChangePin: false })
    await batch.commit()
  }
}
