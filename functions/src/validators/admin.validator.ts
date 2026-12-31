import { z } from "zod"

const userUidSchema = z.string({ error: "user_uid_required" }).min(1, "user_uid_required")

export const topUpSchema = z.object({
  userUid: userUidSchema,
  amount: z
    .number({ error: "amount_required" })
    .int("amount_invalid")
    .min(1, "amount_invalid")
    .max(10_000_000, "amount_invalid"),
  /** Créé par la page admin à chaque recharge : un double clic ne crédite qu'une fois. */
  idempotencyKey: z
    .string({ error: "idempotency_key_required" })
    .regex(/^[A-Za-z0-9_-]{16,64}$/, "idempotency_key_invalid"),
})
export type TopUpInput = z.output<typeof topUpSchema>

export const resetPinSchema = z.object({ userUid: userUidSchema })

export const setUserBlockedSchema = z.object({
  userUid: userUidSchema,
  blocked: z.boolean({ error: "blocked_required" }),
})
