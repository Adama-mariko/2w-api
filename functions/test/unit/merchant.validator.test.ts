import { describe, expect, it } from "vitest"
import { InvalidInputException } from "../../src/exceptions/common/invalid_input.exception"
import {
  becomeMerchantSchema,
  lookupMerchantSchema,
  rejectMerchantSchema,
} from "../../src/validators/merchant.validator"
import { parseInput } from "../../src/validators/parse_input"

describe("merchant validators", () => {
  it("nettoie le nom de la boutique et le lieu", () => {
    expect(
      parseInput(becomeMerchantSchema, {
        shopName: "  Boutique   Ama ",
        location: "Grand Marché,  Lomé",
      }),
    ).toEqual({ shopName: "Boutique Ama", location: "Grand Marché, Lomé" })
  })

  it("refuse un nom ou un lieu trop courts", () => {
    expect(() => parseInput(becomeMerchantSchema, { shopName: "A", location: "" })).toThrow(
      InvalidInputException,
    )
  })

  it("normalise l'ID marchand", () => {
    expect(parseInput(lookupMerchantSchema, { merchantCode: "2wWW 001" })).toEqual({
      merchantCode: "2W-WW001",
    })
    expect(() => parseInput(lookupMerchantSchema, { merchantCode: "nimporte" })).toThrow(
      InvalidInputException,
    )
  })

  it("exige un motif de refus d'au moins 5 caractères", () => {
    expect(() => parseInput(rejectMerchantSchema, { merchantUid: "a", reason: "non" })).toThrow(
      InvalidInputException,
    )
    expect(
      parseInput(rejectMerchantSchema, { merchantUid: "a", reason: " CNI verso floue " }).reason,
    ).toBe("CNI verso floue")
  })
})
