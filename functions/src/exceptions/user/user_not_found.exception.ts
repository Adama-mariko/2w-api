import { AppException } from "../app_exception"

export class UserNotFoundException extends AppException {
  constructor() {
    super("not-found", "user_not_found", "Cet utilisateur n'existe pas.")
  }
}
