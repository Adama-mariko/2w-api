import type { Timestamp } from "firebase-admin/firestore"

export type NotificationType =
  "cash_received" | "merchant_validated" | "merchant_rejected" | "topup"

export interface NotificationDoc {
  uid: string
  type: NotificationType
  title: string
  body: string
  read: boolean
  createdAt: Timestamp
}
