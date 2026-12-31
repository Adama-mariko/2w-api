import { z } from "zod"
import { fullNameSchema, phoneSchema, pinSchema } from "./shared.validator"

export const registerSchema = z.object({
  name: fullNameSchema,
  phone: phoneSchema,
  pin: pinSchema,
})
export type RegisterInput = z.output<typeof registerSchema>

export const checkPhoneSchema = z.object({ phone: phoneSchema })
export type CheckPhoneInput = z.output<typeof checkPhoneSchema>

export const loginSchema = z.object({
  phone: phoneSchema,
  pin: pinSchema,
})
export type LoginInput = z.output<typeof loginSchema>

export const changePinSchema = z.object({
  currentPin: pinSchema,
  newPin: pinSchema,
})
export type ChangePinInput = z.output<typeof changePinSchema>
