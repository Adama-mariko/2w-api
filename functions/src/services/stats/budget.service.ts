import { Timestamp } from "firebase-admin/firestore"
import { db } from "../../firebase"
import { Collections } from "../../models/collections"
import MerchantStatsService, { totalOf, type PeriodTotal } from "./merchant_stats.service"
import { periodStarts } from "./period"

export type BudgetPeriod = {
  /** Encaissé par la boutique (0 pour qui n'est pas marchand). */
  income: PeriodTotal
  /** Dépenses notées. */
  expenses: PeriodTotal
  /** Entrées moins dépenses : peut être négatif. */
  remaining: number
}

export type Budget = { today: BudgetPeriod; week: BudgetPeriod; month: BudgetPeriod }

/** Écran Budget : entrées, dépenses et reste pour le jour, la semaine et le mois. */
export default class BudgetService {
  constructor(private readonly merchantStats = new MerchantStatsService()) {}

  async call(uid: string, now: Date = new Date()): Promise<Budget> {
    const starts = periodStarts(now)
    const owned = db.collection(Collections.expenses).where("uid", "==", uid)
    const since = (date: Date) => owned.where("spentAt", ">=", Timestamp.fromDate(date))

    const [income, today, week, month] = await Promise.all([
      this.merchantStats.call(uid, now),
      totalOf(since(starts.today)),
      totalOf(since(starts.week)),
      totalOf(since(starts.month)),
    ])

    const period = (earned: PeriodTotal, spent: PeriodTotal): BudgetPeriod => ({
      income: earned,
      expenses: spent,
      remaining: earned.total - spent.total,
    })
    return {
      today: period(income.today, today),
      week: period(income.week, week),
      month: period(income.month, month),
    }
  }
}
