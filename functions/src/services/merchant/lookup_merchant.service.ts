import { MerchantNotFoundException } from "../../exceptions/merchant/merchant_not_found.exception"
import { db } from "../../firebase"
import { Collections } from "../../models/collections"
import { MerchantStatus, type MerchantDoc } from "../../models/merchant"
import type { UserDoc } from "../../models/user"

export type MerchantPreview = { merchantCode: string; shopName: string; location: string }

/**
 * Montre au client la boutique qui correspond à un ID, avant qu'il paie.
 * Un marchand non validé, suspendu ou dont le compte est bloqué reste « introuvable ».
 */
export default class LookupMerchantService {
  async call(merchantCode: string): Promise<MerchantPreview> {
    const codeSnap = await db.collection(Collections.merchantCodes).doc(merchantCode).get()
    if (!codeSnap.exists) throw new MerchantNotFoundException(merchantCode)

    const { uid } = codeSnap.data() as { uid: string }
    const [merchantSnap, userSnap] = await Promise.all([
      db.collection(Collections.merchants).doc(uid).get(),
      db.collection(Collections.users).doc(uid).get(),
    ])
    const merchant = merchantSnap.data() as MerchantDoc | undefined
    const user = userSnap.data() as UserDoc | undefined

    if (!merchant || merchant.status !== MerchantStatus.validated || !user || user.blocked) {
      throw new MerchantNotFoundException(merchantCode)
    }
    return { merchantCode, shopName: merchant.shopName, location: merchant.location }
  }
}
