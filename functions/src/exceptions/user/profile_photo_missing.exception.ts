import { AppException } from "../app_exception"

export class ProfilePhotoMissingException extends AppException {
  constructor() {
    super(
      "failed-precondition",
      "profile_photo_missing",
      "La photo n'a pas été envoyée. Réessayez.",
    )
  }
}
