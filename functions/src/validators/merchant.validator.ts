import { z } from "zod"
import { cleanText } from "../utils/format"
import { normalizeMerchantCode } from "../utils/merchant_code"

export const becomeMerchantSchema = z.object({
  shopName: z
    .string({ error: "shop_name_required" })
    .transform(cleanText)
    .pipe(z.string().min(2, "shop_name_too_short").max(80, "shop_name_too_long")),
  location: z
    .string({ error: "location_required" })
    .transform(cleanText)
    .pipe(z.string().min(2, "location_too_short").max(120, "location_too_long")),
})
export type BecomeMerchantInput = z.output<typeof becomeMerchantSchema>

export const merchantCodeSchema = z
  .string({ error: "merchant_code_required" })
  .transform((value, ctx) => {
    const code = normalizeMerchantCode(value)
    if (code === null) {
      ctx.addIssue({ code: "custom", message: "merchant_code_invalid" })
      return z.NEVER
    }
    return code
  })

export const lookupMerchantSchema = z.object({ merchantCode: merchantCodeSchema })

const merchantUidSchema = z
  .string({ error: "merchant_uid_required" })
  .min(1, "merchant_uid_required")

export const approveMerchantSchema = z.object({ merchantUid: merchantUidSchema })

export const rejectMerchantSchema = z.object({
  merchantUid: merchantUidSchema,
  reason: z
    .string({ error: "reason_required" })
    .transform(cleanText)
    .pipe(z.string().min(5, "reason_too_short").max(300, "reason_too_long")),
})
