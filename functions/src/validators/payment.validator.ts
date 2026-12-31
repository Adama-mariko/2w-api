import { z } from "zod"
import { pinSchema } from "./shared.validator"
import { merchantCodeSchema } from "./merchant.validator"

export const paySchema = z.object({
  merchantCode: merchantCodeSchema,
  amount: z
    .number({ error: "amount_required" })
    .int("amount_invalid")
    .min(1, "amount_invalid")
    .max(1_000_000_000, "amount_invalid"),
  pin: pinSchema,
  /** Identifiant unique créé par l'application pour chaque paiement : empêche le double paiement. */
  idempotencyKey: z
    .string({ error: "idempotency_key_required" })
    .regex(/^[A-Za-z0-9_-]{16,64}$/, "idempotency_key_invalid"),
})
export type PayInput = z.output<typeof paySchema>
