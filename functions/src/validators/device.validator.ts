import { z } from "zod"

export const deviceTokenSchema = z.object({
  token: z
    .string({ error: "token_required" })
    .min(20, "token_invalid")
    .max(512, "token_invalid")
    .regex(/^[\w:.-]+$/, "token_invalid"),
})
