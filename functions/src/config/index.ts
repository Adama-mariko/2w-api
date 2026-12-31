export const REGION = "europe-west1"

export const COUNTRY_CODE = "+228"

export const PIN_LENGTH = 4
export const PIN_MAX_ATTEMPTS = 3
export const PIN_LOCK_MINUTES = 15

export const USER_CODE_PREFIX = "2W-US"
export const MERCHANT_CODE_PREFIX = "2W-WW"

export const DEFAULT_LIMITS = {
  maxPerPayment: 100_000,
  maxPerMonth: 500_000,
} as const
