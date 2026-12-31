import { describe, expect, it } from "vitest"
import { updateProfileSchema } from "../../src/validators/profile.validator"

describe("updateProfileSchema", () => {
  it("accepte un nom, une photo, ou les deux", () => {
    expect(updateProfileSchema.parse({ name: "  Kofi   Mensah " })).toEqual({ name: "Kofi Mensah" })
    expect(updateProfileSchema.parse({ photo: "set" })).toEqual({ photo: "set" })
    expect(updateProfileSchema.parse({ name: "Ama", photo: "remove" })).toEqual({
      name: "Ama",
      photo: "remove",
    })
  })

  it("refuse un appel qui ne change rien", () => {
    const result = updateProfileSchema.safeParse({})
    expect(result.success).toBe(false)
  })

  it.each(["", "a", "x".repeat(81), 12, null])("refuse le nom %s", (name) => {
    expect(updateProfileSchema.safeParse({ name }).success).toBe(false)
  })

  it.each(["delete", "", 1, null])("refuse l'action photo %s", (photo) => {
    expect(updateProfileSchema.safeParse({ photo }).success).toBe(false)
  })

  it("ne laisse pas passer un changement de téléphone ou de solde", () => {
    const result = updateProfileSchema.parse({ name: "Ama", phone: "+22890000000", balance: 9_999 })
    expect(result).toEqual({ name: "Ama" })
  })
})
