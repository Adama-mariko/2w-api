import { AppException } from "../app_exception"

export class PermissionDeniedException extends AppException {
  constructor() {
    super("permission-denied", "permission_denied", "Action réservée à l'administration.")
  }
}
