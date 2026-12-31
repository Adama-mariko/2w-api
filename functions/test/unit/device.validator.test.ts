import { describe, expect, it } from "vitest"
import { deviceTokenSchema } from "../../src/validators/device.validator"

describe("deviceTokenSchema", () => {
  it("accepte un jeton FCM", () => {
    const token = `${"a".repeat(22)}:APA91b${"X".repeat(130)}-_`
    expect(deviceTokenSchema.safeParse({ token }).success).toBe(true)
  })

  it.each([
    "",
    "court",
    "a".repeat(513),
    `${"a".repeat(30)} espace`,
    `${"a".repeat(30)}<script>`,
    12,
    null,
  ])("refuse %s", (token) => {
    expect(deviceTokenSchema.safeParse({ token }).success).toBe(false)
  })

  it("exige le jeton", () => {
    expect(deviceTokenSchema.safeParse({}).success).toBe(false)
  })
})
