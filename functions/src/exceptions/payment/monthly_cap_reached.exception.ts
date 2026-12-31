import { AppException } from "../app_exception"

export class MonthlyCapReachedException extends AppException {
  constructor(paidThisMonth: number, maxPerMonth: number) {
    super(
      "failed-precondition",
      "monthly_cap_reached",
      `Vous avez atteint la limite de ${maxPerMonth} FCFA par mois.`,
      { paidThisMonth, maxPerMonth, remaining: Math.max(maxPerMonth - paidThisMonth, 0) },
    )
  }
}
