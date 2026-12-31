import { Timestamp } from "firebase-admin/firestore"
import { db } from "../../firebase"
import { Collections } from "../../models/collections"
import { MerchantStatus } from "../../models/merchant"
import { periodStarts } from "./period"
import { totalOf, type PeriodTotal } from "./merchant_stats.service"

export const ACTIVE_MERCHANT_DAYS = 30

export type AdminStats = {
  today: PeriodTotal
  week: PeriodTotal
  month: PeriodTotal
  all: PeriodTotal
  /** Marchands validés ayant reçu au moins un paiement dans les 30 derniers jours. */
  activeMerchants: number
  validatedMerchants: number
  pendingMerchants: number
}

/** Chiffres du tableau de bord. Seuls les paiements QR réussis comptent, jamais les recharges. */
export default class AdminStatsService {
  async call(now: Date = new Date()): Promise<AdminStats> {
    const starts = periodStarts(now)
    const payments = db
      .collection(Collections.transactions)
      .where("type", "==", "qr_payment")
      .where("status", "==", "success")
    const since = (date: Date) => payments.where("createdAt", ">=", Timestamp.fromDate(date))
    const activeSince = new Date(now.getTime() - ACTIVE_MERCHANT_DAYS * 86_400_000)

    const merchants = db.collection(Collections.merchants)
    const [today, week, month, all, active, validated, pending] = await Promise.all([
      totalOf(since(starts.today)),
      totalOf(since(starts.week)),
      totalOf(since(starts.month)),
      totalOf(payments),
      merchants
        .where("status", "==", MerchantStatus.validated)
        .where("lastSaleAt", ">=", Timestamp.fromDate(activeSince))
        .count()
        .get(),
      merchants.where("status", "==", MerchantStatus.validated).count().get(),
      merchants.where("status", "==", MerchantStatus.pending).count().get(),
    ])

    return {
      today,
      week,
      month,
      all,
      activeMerchants: active.data().count,
      validatedMerchants: validated.data().count,
      pendingMerchants: pending.data().count,
    }
  }
}
