import { AppException } from "../app_exception"

export class InsufficientFundsException extends AppException {
  constructor(amount: number, balance: number) {
    super(
      "failed-precondition",
      "insufficient_funds",
      "Votre solde ne suffit pas pour ce paiement.",
      { amount, balance },
    )
  }
}
