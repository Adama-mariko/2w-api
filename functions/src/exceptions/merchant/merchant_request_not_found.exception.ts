import { AppException } from "../app_exception"

export class MerchantRequestNotFoundException extends AppException {
  constructor() {
    super("not-found", "merchant_request_not_found", "Demande marchand introuvable.")
  }
}
