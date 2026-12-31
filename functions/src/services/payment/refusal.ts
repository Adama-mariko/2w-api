import { randomBytes } from "node:crypto"
import { Timestamp } from "firebase-admin/firestore"
import type { RefusalReason, TransactionDoc } from "../../models/transaction"

export function newReference(): string {
  return `TX-${randomBytes(3).toString("hex").toUpperCase()}`
}

export type RefusalContext = {
  amount: number
  merchantCode: string
  reason: RefusalReason
  payer: { uid: string; name: string; phone: string } | null
  merchant?: { uid: string; name: string } | null
}

/** Document d'un paiement refusé : il garde la trace de la tentative, sans toucher aux soldes. */
export function buildRefusal(context: RefusalContext): TransactionDoc {
  return {
    type: "qr_payment",
    status: "refused",
    reason: context.reason,
    amount: context.amount,
    fee: 0,
    reference: newReference(),
    payerUid: context.payer?.uid ?? null,
    payerName: context.payer?.name ?? null,
    payerPhone: context.payer?.phone ?? null,
    merchantUid: context.merchant?.uid ?? null,
    merchantName: context.merchant?.name ?? null,
    merchantCode: context.merchantCode,
    payerBalanceAfter: null,
    merchantBalanceAfter: null,
    recipientUid: null,
    recipientBalanceAfter: null,
    adminUid: null,
    participants: context.payer ? [context.payer.uid] : [],
    idempotencyKey: null,
    notified: true,
    createdAt: Timestamp.now(),
  }
}
