import { AppException } from "../app_exception"

export class MerchantFilesMissingException extends AppException {
  constructor(missing: string[]) {
    super(
      "failed-precondition",
      "merchant_files_missing",
      "Ajoutez la CNI recto, la CNI verso et votre photo avant d'envoyer.",
      { missing },
    )
  }
}
