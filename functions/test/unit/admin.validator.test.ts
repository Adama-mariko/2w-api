import { describe, expect, it } from "vitest"
import {
  resetPinSchema,
  setUserBlockedSchema,
  topUpSchema,
} from "../../src/validators/admin.validator"

const key = "abcdefgh12345678"

describe("topUpSchema", () => {
  it("accepte une recharge valide", () => {
    expect(
      topUpSchema.safeParse({ userUid: "u1", amount: 5_000, idempotencyKey: key }).success,
    ).toBe(true)
  })

  it.each([0, -5, 1.5, 10_000_001, "5000", null])("refuse le montant %s", (amount) => {
    expect(topUpSchema.safeParse({ userUid: "u1", amount, idempotencyKey: key }).success).toBe(
      false,
    )
  })

  it.each(["", "court", "a b c d e f g h i j k l", 12])("refuse la clé %s", (idempotencyKey) => {
    expect(topUpSchema.safeParse({ userUid: "u1", amount: 100, idempotencyKey }).success).toBe(
      false,
    )
  })

  it("exige l'utilisateur", () => {
    expect(topUpSchema.safeParse({ userUid: "", amount: 100, idempotencyKey: key }).success).toBe(
      false,
    )
  })
})

describe("resetPinSchema et setUserBlockedSchema", () => {
  it("exigent un utilisateur", () => {
    expect(resetPinSchema.safeParse({ userUid: "u1" }).success).toBe(true)
    expect(resetPinSchema.safeParse({}).success).toBe(false)
  })

  it("exigent un booléen pour le blocage", () => {
    expect(setUserBlockedSchema.safeParse({ userUid: "u1", blocked: true }).success).toBe(true)
    expect(setUserBlockedSchema.safeParse({ userUid: "u1", blocked: "oui" }).success).toBe(false)
    expect(setUserBlockedSchema.safeParse({ userUid: "u1" }).success).toBe(false)
  })
})
