import { onCall } from "firebase-functions/v2/https"
import GetLimitsService from "../../services/admin/get_limits.service"
import ResetPinService from "../../services/admin/reset_pin.service"
import RevokeSessionsService from "../../services/admin/revoke_sessions.service"
import SetUserBlockedService from "../../services/admin/set_user_blocked.service"
import TopUpService from "../../services/admin/top_up.service"
import { resetPinSchema, setUserBlockedSchema, topUpSchema } from "../../validators/admin.validator"
import { parseInput } from "../../validators/parse_input"
import { pinPepper } from "../auth/auth.handlers"
import { requireAdmin } from "../common/require_auth"
import { run } from "../common/run"

export const topUp = onCall((request) =>
  run(() => {
    const adminUid = requireAdmin(request)
    return new TopUpService().call({ adminUid, ...parseInput(topUpSchema, request.data) })
  }),
)

export const resetPin = onCall({ secrets: [pinPepper] }, (request) =>
  run(() => {
    requireAdmin(request)
    const { userUid } = parseInput(resetPinSchema, request.data)
    return new ResetPinService().call(userUid)
  }),
)

export const setUserBlocked = onCall((request) =>
  run(async () => {
    const adminUid = requireAdmin(request)
    await new SetUserBlockedService().call({
      adminUid,
      ...parseInput(setUserBlockedSchema, request.data),
    })
    return { ok: true }
  }),
)

export const getLimits = onCall((request) =>
  run(() => {
    requireAdmin(request)
    return new GetLimitsService().call()
  }),
)

export const revokeAdminSessions = onCall((request) =>
  run(async () => {
    await new RevokeSessionsService().call(requireAdmin(request))
    return { ok: true }
  }),
)
