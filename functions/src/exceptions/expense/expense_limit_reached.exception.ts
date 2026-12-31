import { AppException } from "../app_exception"

export class ExpenseLimitReachedException extends AppException {
  constructor(max: number) {
    super(
      "failed-precondition",
      "expense_limit_reached",
      `Vous avez atteint ${max} dépenses. Supprimez-en pour en ajouter.`,
      { max },
    )
  }
}
