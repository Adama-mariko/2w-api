import { HttpsError } from "firebase-functions/v2/https"
import { logger } from "firebase-functions/v2"
import { AppException } from "../../exceptions/app_exception"

/** Transforme une exception métier en erreur d'appel { id, message, extras } lisible par l'app. */
export function toHttpsError(error: unknown): HttpsError {
  if (error instanceof HttpsError) return error
  if (error instanceof AppException) {
    return new HttpsError(error.code, error.message, {
      id: error.id,
      message: error.message,
      extras: error.extras ?? null,
    })
  }

  logger.error("Erreur inattendue", error)
  return new HttpsError("internal", "Une erreur est survenue. Réessayez dans un instant.", {
    id: "internal_error",
  })
}

export async function run<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action()
  } catch (error) {
    throw toHttpsError(error)
  }
}
