import { AppException } from "../app_exception"

export class SelfPaymentException extends AppException {
  constructor() {
    super("failed-precondition", "self_payment", "Vous ne pouvez pas vous payer vous-même.")
  }
}
