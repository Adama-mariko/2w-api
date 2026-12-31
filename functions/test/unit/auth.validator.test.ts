import { describe, expect, it } from "vitest"
import { InvalidInputException } from "../../src/exceptions/common/invalid_input.exception"
import {
  changePinSchema,
  checkPhoneSchema,
  loginSchema,
  registerSchema,
} from "../../src/validators/auth.validator"
import { parseInput } from "../../src/validators/parse_input"

describe("auth validators", () => {
  it("normalise le nom et le numéro à l'inscription", () => {
    const input = parseInput(registerSchema, {
      name: "  Kofi    Mensah ",
      phone: "90 12 34 56",
      pin: "1234",
    })
    expect(input).toEqual({ name: "Kofi Mensah", phone: "+22890123456", pin: "1234" })
  })

  it("liste tous les champs invalides", () => {
    try {
      parseInput(registerSchema, { name: "K", phone: "12", pin: "12" })
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(InvalidInputException)
      expect((error as InvalidInputException).extras).toEqual({
        fields: { name: "name_too_short", phone: "phone_invalid", pin: "pin_invalid" },
      })
    }
  })

  it("refuse des données absentes ou d'un mauvais type", () => {
    expect(() => parseInput(loginSchema, undefined)).toThrow(InvalidInputException)
    expect(() => parseInput(loginSchema, { phone: 90123456, pin: 1234 })).toThrow(
      InvalidInputException,
    )
  })

  it("exige deux PIN valides pour le changement", () => {
    expect(parseInput(changePinSchema, { currentPin: "1111", newPin: "2222" })).toEqual({
      currentPin: "1111",
      newPin: "2222",
    })
    expect(() => parseInput(changePinSchema, { currentPin: "1111", newPin: "22" })).toThrow(
      InvalidInputException,
    )
  })

  it("checkPhone normalise le numéro et refuse un numéro invalide", () => {
    expect(parseInput(checkPhoneSchema, { phone: "90 12 34 56" })).toEqual({
      phone: "+22890123456",
    })
    expect(() => parseInput(checkPhoneSchema, { phone: "12" })).toThrow(InvalidInputException)
    expect(() => parseInput(checkPhoneSchema, undefined)).toThrow(InvalidInputException)
  })
})
