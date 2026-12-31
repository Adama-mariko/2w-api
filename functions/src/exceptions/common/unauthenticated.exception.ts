import { AppException } from "../app_exception"

export class UnauthenticatedException extends AppException {
  constructor() {
    super("unauthenticated", "unauthenticated", "Connexion requise.")
  }
}
