import { AggregateField, Timestamp, type Query } from "firebase-admin/firestore"
import { db } from "../../firebase"
import { Collections } from "../../models/collections"
import { periodStarts } from "./period"

export type PeriodTotal = { count: number; total: number }

export type MerchantStats = { today: PeriodTotal; week: PeriodTotal; month: PeriodTotal }

/** Aggregation Firestore : le serveur compte et additionne, sans lire les documents. */
export async function totalOf(query: Query): Promise<PeriodTotal> {
  const snapshot = await query
    .aggregate({ count: AggregateField.count(), total: AggregateField.sum("amount") })
    .get()
  const { count, total } = snapshot.data()
  return { count, total: total ?? 0 }
}

/** Montants encaissés par un marchand : aujourd'hui, cette semaine (depuis lundi), ce mois-ci. */
export default class MerchantStatsService {
  async call(merchantUid: string, now: Date = new Date()): Promise<MerchantStats> {
    const starts = periodStarts(now)
    const received = db
      .collection(Collections.transactions)
      .where("merchantUid", "==", merchantUid)
      .where("status", "==", "success")
    const since = (date: Date) => received.where("createdAt", ">=", Timestamp.fromDate(date))

    const [today, week, month] = await Promise.all([
      totalOf(since(starts.today)),
      totalOf(since(starts.week)),
      totalOf(since(starts.month)),
    ])
    return { today, week, month }
  }
}
