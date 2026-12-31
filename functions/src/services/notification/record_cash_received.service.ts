import { FieldValue } from "firebase-admin/firestore"
import { db } from "../../firebase"
import { Collections } from "../../models/collections"
import type { NotificationDoc } from "../../models/notification"
import type { TransactionDoc } from "../../models/transaction"
import { formatAmount } from "../../utils/format"

/**
 * Prévient le marchand qu'il a reçu un paiement : « Cash reçu + 5 000 FCFA ».
 *
 * Le déclencheur Firestore peut être appelé deux fois pour la même transaction. Le drapeau
 * `notified` est donc pris dans une transaction : un seul appel crée la notification.
 */
export default class RecordCashReceivedService {
  async call(transactionId: string): Promise<boolean> {
    return db.runTransaction(async (tx) => {
      const ref = db.collection(Collections.transactions).doc(transactionId)
      const snapshot = await tx.get(ref)
      const transaction = snapshot.data() as TransactionDoc | undefined

      if (
        !transaction ||
        transaction.type !== "qr_payment" ||
        transaction.status !== "success" ||
        transaction.notified ||
        !transaction.merchantUid
      ) {
        return false
      }

      const notification: Omit<NotificationDoc, "createdAt"> & { createdAt: FieldValue } = {
        uid: transaction.merchantUid,
        type: "cash_received",
        title: `Cash reçu + ${formatAmount(transaction.amount)}`,
        body: `Paiement de ${transaction.payerName ?? "un client"} · ${transaction.reference}`,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      }
      tx.update(ref, { notified: true })
      tx.set(db.collection(Collections.notifications).doc(`cash_${transactionId}`), notification)
      return true
    })
  }
}
