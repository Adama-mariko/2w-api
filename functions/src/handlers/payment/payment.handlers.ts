import { onCall } from "firebase-functions/v2/https"
import PayService from "../../services/payment/pay.service"
import { paySchema } from "../../validators/payment.validator"
import { parseInput } from "../../validators/parse_input"
import { pinPepper } from "../auth/auth.handlers"
import { requireAuth } from "../common/require_auth"
import { run } from "../common/run"

export const pay = onCall({ secrets: [pinPepper] }, (request) =>
  run(() => {
    const uid = requireAuth(request)
    return new PayService().call({ uid, ...parseInput(paySchema, request.data) })
  }),
)
