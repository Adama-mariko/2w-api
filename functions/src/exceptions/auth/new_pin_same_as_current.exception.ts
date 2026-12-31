import { AppException } from "../app_exception"

export class NewPinSameAsCurrentException extends AppException {
  constructor() {
    super(
      "invalid-argument",
      "new_pin_same_as_current",
      "Le nouveau PIN doit être différent de l'ancien.",
    )
  }
}
