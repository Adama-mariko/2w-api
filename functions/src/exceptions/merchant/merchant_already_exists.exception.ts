import { AppException } from "../app_exception"

export class MerchantAlreadyExistsException extends AppException {
  constructor(status: string) {
    super("already-exists", "merchant_already_exists", "Vous avez déjà une demande marchand.", {
      status,
    })
  }
}
