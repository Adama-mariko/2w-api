import { describe, expect, it } from "vitest"
import { monthKey, startOfDay, startOfMonth, startOfWeek } from "../../src/utils/time"

describe("time", () => {
  it("donne la clé du mois", () => {
    expect(monthKey(new Date("2026-12-31T23:59:59Z"))).toBe("2026-12")
    expect(monthKey(new Date("2027-01-01T00:00:00Z"))).toBe("2027-01")
  })

  it("commence la semaine le lundi", () => {
    // 2026-12-31 est un jeudi, le lundi précédent est le 28 décembre.
    expect(startOfWeek(new Date("2026-12-31T10:00:00Z")).toISOString()).toBe(
      "2026-12-28T00:00:00.000Z",
    )
    // Un dimanche appartient à la semaine qui a commencé le lundi d'avant.
    expect(startOfWeek(new Date("2027-01-03T10:00:00Z")).toISOString()).toBe(
      "2026-12-28T00:00:00.000Z",
    )
    // Un lundi est son propre début de semaine.
    expect(startOfWeek(new Date("2026-12-28T00:00:00Z")).toISOString()).toBe(
      "2026-12-28T00:00:00.000Z",
    )
  })

  it("donne le début du jour et du mois", () => {
    expect(startOfDay(new Date("2026-12-31T18:30:00Z")).toISOString()).toBe(
      "2026-12-31T00:00:00.000Z",
    )
    expect(startOfMonth(new Date("2026-12-31T18:30:00Z")).toISOString()).toBe(
      "2026-12-01T00:00:00.000Z",
    )
  })
})
