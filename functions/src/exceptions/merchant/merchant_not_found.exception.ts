import { AppException } from "../app_exception"

export class MerchantNotFoundException extends AppException {
  constructor(merchantCode: string) {
    super(
      "failed-precondition",
      "merchant_not_found",
      `Aucun marchand validé ne correspond à l'ID ${merchantCode}. Vérifiez l'ID avec le marchand.`,
      { merchantCode },
    )
  }
}
