import { AppException } from "../app_exception"

export class AccountBlockedException extends AppException {
  constructor() {
    super(
      "failed-precondition",
      "account_blocked",
      "Votre compte a été bloqué par l'administrateur.",
    )
  }
}
