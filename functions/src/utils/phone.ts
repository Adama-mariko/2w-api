import { COUNTRY_CODE } from "../config"

/**
 * Normalise un numéro togolais au format international (+228XXXXXXXX).
 * Accepte « 90 12 34 56 », « 228 90123456 », « +22890123456 » ou « 0022890123456 ».
 * Renvoie null si le numéro n'a pas 8 chiffres.
 */
export function normalizePhone(raw: string): string | null {
  const cleaned = raw.replace(/[\s().-]/g, "")
  const national = COUNTRY_CODE.slice(1)

  let digits = cleaned
  if (cleaned.startsWith(COUNTRY_CODE)) {
    digits = cleaned.slice(COUNTRY_CODE.length)
  } else if (cleaned.startsWith(`00${national}`)) {
    digits = cleaned.slice(national.length + 2)
  } else if (cleaned.startsWith(national) && cleaned.length === national.length + 8) {
    digits = cleaned.slice(national.length)
  }

  return /^\d{8}$/.test(digits) ? `${COUNTRY_CODE}${digits}` : null
}
