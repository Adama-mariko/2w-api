import { AppException } from "../app_exception"

export class IdempotencyKeyReusedException extends AppException {
  constructor() {
    super(
      "failed-precondition",
      "idempotency_key_reused",
      "Cette demande a déjà été utilisée pour une autre opération. Recommencez.",
    )
  }
}
