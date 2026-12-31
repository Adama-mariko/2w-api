import { AppException } from "../app_exception"

export class MerchantNotPendingException extends AppException {
  constructor(status: string) {
    super("failed-precondition", "merchant_not_pending", "Cette demande a déjà été traitée.", {
      status,
    })
  }
}
