import { describe, expect, it } from "vitest"
import { addExpenseSchema, deleteExpenseSchema } from "../../src/validators/expense.validator"

describe("addExpenseSchema", () => {
  it("accepte une dépense et nettoie le libellé", () => {
    const result = addExpenseSchema.parse({ label: "  Achat   de marchandise ", amount: 20_000 })
    expect(result).toEqual({ label: "Achat de marchandise", amount: 20_000, spentOn: undefined })
  })

  it("convertit le jour en date", () => {
    const today = new Date().toISOString().slice(0, 10)
    const result = addExpenseSchema.parse({ label: "Transport", amount: 3_000, spentOn: today })
    expect(result.spentOn).toBeInstanceOf(Date)
  })

  it.each([0, -1, 2.5, "3000", null, 1_000_000_001])("refuse le montant %s", (amount) => {
    expect(addExpenseSchema.safeParse({ label: "Transport", amount }).success).toBe(false)
  })

  it.each(["", " ", "a", "x".repeat(61), 12, null])("refuse le libellé %s", (label) => {
    expect(addExpenseSchema.safeParse({ label, amount: 100 }).success).toBe(false)
  })

  it.each(["2999-01-01", "2026-02-30", "hier"])("refuse le jour %s", (spentOn) => {
    expect(addExpenseSchema.safeParse({ label: "Taxi", amount: 100, spentOn }).success).toBe(false)
  })
})

describe("deleteExpenseSchema", () => {
  it("exige l'identifiant", () => {
    expect(deleteExpenseSchema.safeParse({ expenseId: "abc" }).success).toBe(true)
    expect(deleteExpenseSchema.safeParse({ expenseId: "" }).success).toBe(false)
    expect(deleteExpenseSchema.safeParse({}).success).toBe(false)
  })
})
