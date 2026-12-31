import { FieldValue, Timestamp } from "firebase-admin/firestore"
import { IdempotencyKeyReusedException } from "../../exceptions/common/idempotency_key_reused.exception"
import { UserNotFoundException } from "../../exceptions/user/user_not_found.exception"
import { db } from "../../firebase"
import { Collections } from "../../models/collections"
import type { NotificationDoc } from "../../models/notification"
import type { TransactionDoc } from "../../models/transaction"
import type { UserDoc } from "../../models/user"
import { newReference } from "../payment/refusal"

export type TopUpParams = {
  adminUid: string
  userUid: string
  amount: number
  idempotencyKey: string
}

export type TopUpResult = {
  transactionId: string
  reference: string
  amount: number
  newBalance: number
  replayed: boolean
}

/**
 * Crédite le compte d'un utilisateur (monnaie fictive de la V1). La recharge est une
 * transaction de type `topup` : elle apparaît dans l'historique comme « Recharge World-Wallet »
 * et ne compte pas dans le plafond mensuel.
 */
export default class TopUpService {
  async call(params: TopUpParams): Promise<TopUpResult> {
    return db.runTransaction(async (tx) => {
      const transactionRef = db
        .collection(Collections.transactions)
        .doc(`topup_${params.idempotencyKey}`)
      const userRef = db.collection(Collections.users).doc(params.userUid)
      const [existing, userSnap] = await Promise.all([tx.get(transactionRef), tx.get(userRef)])

      if (existing.exists) {
        const done = existing.data() as TransactionDoc
        if (done.amount !== params.amount || done.recipientUid !== params.userUid) {
          throw new IdempotencyKeyReusedException()
        }
        return {
          transactionId: existing.id,
          reference: done.reference,
          amount: done.amount,
          newBalance: done.recipientBalanceAfter ?? 0,
          replayed: true,
        }
      }
      if (!userSnap.exists) throw new UserNotFoundException()

      const user = userSnap.data() as UserDoc
      const newBalance = user.balance + params.amount
      const reference = newReference()

      const transaction: TransactionDoc = {
        type: "topup",
        status: "success",
        reason: null,
        amount: params.amount,
        fee: 0,
        reference,
        payerUid: null,
        payerName: null,
        payerPhone: null,
        merchantUid: null,
        merchantName: null,
        merchantCode: null,
        payerBalanceAfter: null,
        merchantBalanceAfter: null,
        recipientUid: params.userUid,
        recipientBalanceAfter: newBalance,
        adminUid: params.adminUid,
        participants: [params.userUid],
        idempotencyKey: params.idempotencyKey,
        notified: true,
        createdAt: Timestamp.now(),
      }
      const notification: Omit<NotificationDoc, "createdAt"> & { createdAt: FieldValue } = {
        uid: params.userUid,
        type: "topup",
        title: "Compte rechargé",
        body: `World-Wallet a crédité ${params.amount} FCFA sur votre compte.`,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      }

      tx.update(userRef, { balance: newBalance })
      tx.set(transactionRef, transaction)
      tx.set(db.collection(Collections.notifications).doc(), notification)

      return {
        transactionId: transactionRef.id,
        reference,
        amount: params.amount,
        newBalance,
        replayed: false,
      }
    })
  }
}
