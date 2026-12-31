import { AppException } from "../app_exception"

export class PinChangeRequiredException extends AppException {
  constructor() {
    super(
      "failed-precondition",
      "pin_change_required",
      "Votre PIN a été réinitialisé. Choisissez-en un nouveau.",
    )
  }
}
