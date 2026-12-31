import type { Timestamp } from "firebase-admin/firestore"

/** Dépense notée par l'utilisateur dans « Mes dépenses ». Elle ne modifie jamais le solde 2W. */
export interface ExpenseDoc {
  uid: string
  label: string
  amount: number
  spentAt: Timestamp
  createdAt: Timestamp
}

export const MAX_EXPENSES_PER_USER = 1_000
