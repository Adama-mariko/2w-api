import { AppException } from "../app_exception"

export class AmountTooHighException extends AppException {
  constructor(amount: number, maxPerPayment: number) {
    super(
      "failed-precondition",
      "amount_too_high",
      `Un paiement ne peut pas dépasser ${maxPerPayment} FCFA.`,
      { amount, maxPerPayment },
    )
  }
}
