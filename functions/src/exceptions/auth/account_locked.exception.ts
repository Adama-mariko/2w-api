import { AppException } from "../app_exception"

export class AccountLockedException extends AppException {
  /** `lockedUntil` est un horodatage en millisecondes : l'app en tire le compte à rebours. */
  constructor(lockedUntil: number) {
    super("failed-precondition", "account_locked", "Compte bloqué 15 minutes.", { lockedUntil })
  }
}
