import { afterEach, describe, expect, it } from "vitest"
import {
  burnPinVerification,
  generateTemporaryPin,
  hashPin,
  isValidPin,
  verifyPin,
} from "../../src/utils/pin"

describe("pin", () => {
  afterEach(() => {
    process.env.PIN_PEPPER = "test-pepper"
  })

  it("valide uniquement 4 chiffres", () => {
    expect(isValidPin("1234")).toBe(true)
    expect(isValidPin("0000")).toBe(true)
    for (const bad of ["123", "12345", "12a4", "", " 123", "1 34"]) {
      expect(isValidPin(bad)).toBe(false)
    }
  })

  it("vérifie le bon PIN et refuse les autres", async () => {
    const hash = await hashPin("4821")
    expect(await verifyPin("4821", hash)).toBe(true)
    expect(await verifyPin("4822", hash)).toBe(false)
  })

  it("ne stocke jamais le PIN en clair et sale chaque hash", async () => {
    const [a, b] = await Promise.all([hashPin("4821"), hashPin("4821")])
    expect(a).not.toContain("4821")
    expect(a).not.toBe(b)
  })

  it("refuse un hash mal formé", async () => {
    expect(await verifyPin("1234", "n'importe quoi")).toBe(false)
    expect(await verifyPin("1234", "s1:zz")).toBe(false)
  })

  it("dépend du poivre du serveur", async () => {
    const hash = await hashPin("4821")
    process.env.PIN_PEPPER = "autre-poivre"
    expect(await verifyPin("4821", hash)).toBe(false)
  })

  it("génère un PIN temporaire de 4 chiffres", () => {
    for (let i = 0; i < 200; i++) expect(isValidPin(generateTemporaryPin())).toBe(true)
  })

  it("exécute une fausse vérification sans erreur", async () => {
    await expect(burnPinVerification("1234")).resolves.toBeUndefined()
  })
})

describe("pin sans poivre", () => {
  it("refuse de hacher ou de vérifier quand PIN_PEPPER est absent", async () => {
    const saved = process.env.PIN_PEPPER
    const hash = await hashPin("4821")
    try {
      delete process.env.PIN_PEPPER
      await expect(hashPin("4821")).rejects.toThrow("PIN_PEPPER")
      await expect(verifyPin("4821", hash)).rejects.toThrow("PIN_PEPPER")
      process.env.PIN_PEPPER = ""
      await expect(hashPin("4821")).rejects.toThrow("PIN_PEPPER")
    } finally {
      process.env.PIN_PEPPER = saved
    }
  })
})
