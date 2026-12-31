import { AppException } from "../app_exception"

export class CannotBlockSelfException extends AppException {
  constructor() {
    super(
      "failed-precondition",
      "cannot_block_self",
      "Vous ne pouvez pas bloquer votre propre compte.",
    )
  }
}
