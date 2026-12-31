import { onCall } from "firebase-functions/v2/https"
import { defineSecret } from "firebase-functions/params"
import ChangePinService from "../../services/auth/change_pin.service"
import CheckPhoneService from "../../services/auth/check_phone.service"
import LoginService from "../../services/auth/login.service"
import RegisterService from "../../services/auth/register.service"
import {
  changePinSchema,
  checkPhoneSchema,
  loginSchema,
  registerSchema,
} from "../../validators/auth.validator"
import { parseInput } from "../../validators/parse_input"
import { requireAuth } from "../common/require_auth"
import { run } from "../common/run"

export const pinPepper = defineSecret("PIN_PEPPER")
const options = { secrets: [pinPepper] }

export const register = onCall(options, (request) =>
  run(() => new RegisterService().call(parseInput(registerSchema, request.data))),
)

export const checkPhone = onCall((request) =>
  run(() => new CheckPhoneService().call(parseInput(checkPhoneSchema, request.data))),
)

export const login = onCall(options, (request) =>
  run(() => new LoginService().call(parseInput(loginSchema, request.data))),
)

export const changePin = onCall(options, (request) =>
  run(async () => {
    const uid = requireAuth(request)
    await new ChangePinService().call({ uid, ...parseInput(changePinSchema, request.data) })
    return { ok: true }
  }),
)
