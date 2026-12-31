import { MERCHANT_CODE_PREFIX } from "../config"

/**
 * Accepte « 2W-WW001 », « 2wWW001 » ou « 2W-WW 001 » et renvoie « 2W-WW001 ».
 * Renvoie null si ce n'est pas un identifiant marchand.
 */
export function normalizeMerchantCode(raw: string): string | null {
  const compact = raw.replace(/[\s-]/g, "").toUpperCase()
  const prefix = MERCHANT_CODE_PREFIX.replace("-", "")
  const match = new RegExp(`^${prefix}(\\d{3,})$`).exec(compact)
  return match ? `${MERCHANT_CODE_PREFIX}${match[1]}` : null
}
