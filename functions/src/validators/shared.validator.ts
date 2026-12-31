import { z } from "zod"
import { isValidPin } from "../utils/pin"
import { cleanText } from "../utils/format"
import { normalizePhone } from "../utils/phone"

export const phoneSchema = z.string({ error: "phone_required" }).transform((value, ctx) => {
  const phone = normalizePhone(value)
  if (phone === null) {
    ctx.addIssue({ code: "custom", message: "phone_invalid" })
    return z.NEVER
  }
  return phone
})

export const pinSchema = z
  .string({ error: "pin_required" })
  .refine(isValidPin, { message: "pin_invalid" })

export const fullNameSchema = z
  .string({ error: "name_required" })
  .transform(cleanText)
  .pipe(z.string().min(2, "name_too_short").max(80, "name_too_long"))
