import { describe, expect, it } from "vitest"
import { normalizePhone } from "../../src/utils/phone"

describe("normalizePhone", () => {
  it.each([
    ["90 12 34 56", "+22890123456"],
    ["90123456", "+22890123456"],
    ["+228 90 12 34 56", "+22890123456"],
    ["+22890123456", "+22890123456"],
    ["22890123456", "+22890123456"],
    ["0022890123456", "+22890123456"],
    ["(90) 12-34.56", "+22890123456"],
  ])("accepte %s", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected)
  })

  it("garde un numéro de 8 chiffres qui commence par 228", () => {
    expect(normalizePhone("22812345")).toBe("+22822812345")
  })

  it.each(["", "1234567", "123456789", "+33612345678", "abcdefgh", "+228 9012"])(
    "refuse %j",
    (input) => {
      expect(normalizePhone(input)).toBeNull()
    },
  )
})
