import { FieldValue } from "firebase-admin/firestore"
import { MerchantNotPendingException } from "../../exceptions/merchant/merchant_not_pending.exception"
import { MerchantRequestNotFoundException } from "../../exceptions/merchant/merchant_request_not_found.exception"
import { db } from "../../firebase"
import { Collections } from "../../models/collections"
import { MerchantStatus, type MerchantDoc } from "../../models/merchant"
import type { NotificationDoc } from "../../models/notification"

export type RejectMerchantParams = { merchantUid: string; adminUid: string; reason: string }

/** Refuse la demande. Le motif est obligatoire : le marchand le voit dans l'application. */
export default class RejectMerchantService {
  async call(params: RejectMerchantParams): Promise<void> {
    await db.runTransaction(async (tx) => {
      const merchantRef = db.collection(Collections.merchants).doc(params.merchantUid)
      const snapshot = await tx.get(merchantRef)
      if (!snapshot.exists) throw new MerchantRequestNotFoundException()

      const merchant = snapshot.data() as MerchantDoc
      if (merchant.status !== MerchantStatus.pending) {
        throw new MerchantNotPendingException(merchant.status)
      }

      tx.update(merchantRef, {
        status: MerchantStatus.rejected,
        rejectionReason: params.reason,
        reviewedAt: FieldValue.serverTimestamp(),
        reviewedBy: params.adminUid,
      })

      const notification: Omit<NotificationDoc, "createdAt"> & { createdAt: FieldValue } = {
        uid: merchant.uid,
        type: "merchant_rejected",
        title: "Demande marchand refusée",
        body: params.reason,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      }
      tx.set(db.collection(Collections.notifications).doc(), notification)
    })
  }
}
