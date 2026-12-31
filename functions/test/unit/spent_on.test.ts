import { describe, expect, it } from "vitest"
import { parseSpentOn } from "../../src/utils/spent_on"

const NOW = new Date("2026-12-31T10:00:00Z")

describe("parseSpentOn", () => {
  it("accepte aujourd'hui, hier et il y a un an", () => {
    expect(parseSpentOn("2026-12-31", NOW)?.toISOString()).toBe("2026-12-31T12:00:00.000Z")
    expect(parseSpentOn("2026-12-30", NOW)).not.toBeNull()
    expect(parseSpentOn("2025-12-31", NOW)).not.toBeNull()
  })

  it("accepte le 29 février d'une année bissextile", () => {
    expect(parseSpentOn("2028-02-29", new Date("2028-03-01T00:00:00Z"))).not.toBeNull()
  })

  it.each([
    ["demain", "2027-01-01"],
    ["trop ancienne", "2025-12-30"],
    ["inexistante", "2026-02-30"],
    ["29 février d'une année normale", "2026-02-29"],
    ["mois 13", "2026-13-01"],
    ["format libre", "31/12/2026"],
    ["texte", "hier"],
    ["vide", ""],
    ["avec l'heure", "2026-12-31T10:00:00Z"],
  ])("refuse une date %s", (_name, value) => {
    expect(parseSpentOn(value, NOW)).toBeNull()
  })
})
