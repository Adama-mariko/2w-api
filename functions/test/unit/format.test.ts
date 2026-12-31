import { describe, expect, it } from "vitest"
import { formatAmount } from "../../src/utils/format"

describe("formatAmount", () => {
  it.each([
    [0, "0 FCFA"],
    [500, "500 FCFA"],
    [1_000, "1 000 FCFA"],
    [5_000, "5 000 FCFA"],
    [100_000, "100 000 FCFA"],
    [1_234_567, "1 234 567 FCFA"],
  ])("formate %i", (amount, expected) => {
    expect(formatAmount(amount)).toBe(expected)
  })
})
