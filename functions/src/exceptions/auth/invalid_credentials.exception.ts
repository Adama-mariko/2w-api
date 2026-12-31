import { AppException } from "../app_exception"

export class InvalidCredentialsException extends AppException {
  constructor() {
    super("failed-precondition", "invalid_credentials", "Numéro ou code PIN incorrect.")
  }
}
