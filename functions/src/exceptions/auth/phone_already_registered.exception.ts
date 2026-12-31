import { AppException } from "../app_exception"

export class PhoneAlreadyRegisteredException extends AppException {
  constructor() {
    super("already-exists", "phone_already_registered", "Ce numéro a déjà un compte 2W.")
  }
}
