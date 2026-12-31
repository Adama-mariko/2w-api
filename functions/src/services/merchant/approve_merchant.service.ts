import { FieldValue } from "firebase-admin/firestore"
import { MERCHANT_CODE_PREFIX } from "../../config"
import { MerchantNotPendingException } from "../../exceptions/merchant/merchant_not_pending.exception"
import { MerchantRequestNotFoundException } from "../../exceptions/merchant/merchant_request_not_found.exception"
import { db } from "../../firebase"
import { Collections } from "../../models/collections"
import { MerchantStatus, type MerchantDoc } from "../../models/merchant"
import type { NotificationDoc } from "../../models/notification"
import { formatCode } from "../../utils/format"
import { takeSequence } from "../common/take_sequence"

export type ApproveMerchantParams = { merchantUid: string; adminUid: string }

/** Valide la demande et attribue l'ID marchand (2W-WW001, 002…) sans doublon possible. */
export default class ApproveMerchantService {
  async call(params: ApproveMerchantParams): Promise<{ merchantCode: string }> {
    return db.runTransaction(async (tx) => {
      const merchantRef = db.collection(Collections.merchants).doc(params.merchantUid)
      const snapshot = await tx.get(merchantRef)
      if (!snapshot.exists) throw new MerchantRequestNotFoundException()

      const merchant = snapshot.data() as MerchantDoc
      if (merchant.status !== MerchantStatus.pending) {
        throw new MerchantNotPendingException(merchant.status)
      }

      const merchantCode = formatCode(MERCHANT_CODE_PREFIX, await takeSequence(tx, "merchants"))

      tx.update(merchantRef, {
        status: MerchantStatus.validated,
        merchantCode,
        rejectionReason: null,
        reviewedAt: FieldValue.serverTimestamp(),
        reviewedBy: params.adminUid,
      })
      tx.set(db.collection(Collections.merchantCodes).doc(merchantCode), { uid: merchant.uid })

      const notification: Omit<NotificationDoc, "createdAt"> & { createdAt: FieldValue } = {
        uid: merchant.uid,
        type: "merchant_validated",
        title: "Compte marchand activé",
        body: `Votre ID : ${merchantCode}`,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      }
      tx.set(db.collection(Collections.notifications).doc(), notification)

      return { merchantCode }
    })
  }
}
