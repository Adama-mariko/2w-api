import { describe, expect, it } from "vitest"
import { normalizeMerchantCode } from "../../src/utils/merchant_code"

describe("normalizeMerchantCode", () => {
  it.each([
    ["2W-WW001", "2W-WW001"],
    ["2w-ww001", "2W-WW001"],
    ["2WWW001", "2W-WW001"],
    ["2W-WW 001", "2W-WW001"],
    [" 2W-WW012 ", "2W-WW012"],
    ["2W-WW1234", "2W-WW1234"],
  ])("accepte %j", (input, expected) => {
    expect(normalizeMerchantCode(input)).toBe(expected)
  })

  it.each(["", "WW001", "2W-US001", "2W-WW01", "2W-WW", "2W-WWabc", "2W-WW001x"])(
    "refuse %j",
    (input) => {
      expect(normalizeMerchantCode(input)).toBeNull()
    },
  )
})
