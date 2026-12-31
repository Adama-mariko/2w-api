import type { FunctionsErrorCode } from "firebase-functions/v2/https"

/**
 * Erreur métier. L'`id` est stable (snake_case) : l'application s'en sert pour choisir l'écran.
 * Même forme que l'API Jeko : { id, message, extras }.
 */
export class AppException extends Error {
  constructor(
    readonly code: FunctionsErrorCode,
    readonly id: string,
    message: string,
    readonly extras?: Record<string, unknown>,
  ) {
    super(message)
    this.name = new.target.name
  }
}
