import type { Timestamp } from "firebase-admin/firestore"

export type TransactionType = "qr_payment" | "topup"
export type TransactionStatus = "success" | "refused"

/** Raisons d'un paiement refusé, consignées pour l'administration. */
export type RefusalReason =
  | "wrong_pin"
  | "account_locked"
  | "account_blocked"
  | "pin_change_required"
  | "merchant_not_found"
  | "self_payment"
  | "amount_too_high"
  | "insufficient_funds"
  | "monthly_cap_reached"

export interface TransactionDoc {
  type: TransactionType
  status: TransactionStatus
  reason: RefusalReason | null
  amount: number
  fee: number
  reference: string
  payerUid: string | null
  payerName: string | null
  payerPhone: string | null
  merchantUid: string | null
  merchantName: string | null
  merchantCode: string | null
  payerBalanceAfter: number | null
  merchantBalanceAfter: number | null
  /** Recharge : le compte crédité, et l'administrateur qui l'a faite. */
  recipientUid: string | null
  recipientBalanceAfter: number | null
  adminUid: string | null
  /** Les deux parties : sert à l'historique de chacun (array-contains). */
  participants: string[]
  idempotencyKey: string | null
  notified: boolean
  createdAt: Timestamp
}

export interface MonthlySpendDoc {
  uid: string
  month: string
  total: number
}
