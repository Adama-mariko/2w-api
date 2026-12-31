import { z } from "zod"
import { cleanText } from "../utils/format"
import { parseSpentOn } from "../utils/spent_on"

export const addExpenseSchema = z.object({
  label: z
    .string({ error: "label_required" })
    .transform(cleanText)
    .pipe(z.string().min(2, "label_too_short").max(60, "label_too_long")),
  amount: z
    .number({ error: "amount_required" })
    .int("amount_invalid")
    .min(1, "amount_invalid")
    .max(1_000_000_000, "amount_invalid"),
  /** Jour de la dépense, "2026-12-30". Sans date, c'est maintenant. */
  spentOn: z
    .string()
    .optional()
    .transform((value, ctx) => {
      if (value === undefined) return undefined
      const date = parseSpentOn(value)
      if (date === null) {
        ctx.addIssue({ code: "custom", message: "spent_on_invalid" })
        return z.NEVER
      }
      return date
    }),
})
export type AddExpenseInput = z.output<typeof addExpenseSchema>

export const deleteExpenseSchema = z.object({
  expenseId: z.string({ error: "expense_id_required" }).min(1, "expense_id_required"),
})
