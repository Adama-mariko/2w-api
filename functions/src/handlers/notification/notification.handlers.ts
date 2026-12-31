import { onCall } from "firebase-functions/v2/https"
import { onDocumentCreated } from "firebase-functions/v2/firestore"
import DeviceTokensService from "../../services/device/device_tokens.service"
import RecordCashReceivedService from "../../services/notification/record_cash_received.service"
import SendPushService from "../../services/notification/send_push.service"
import type { NotificationDoc } from "../../models/notification"
import { deviceTokenSchema } from "../../validators/device.validator"
import { parseInput } from "../../validators/parse_input"
import { requireAuth } from "../common/require_auth"
import { run } from "../common/run"

export const registerDevice = onCall((request) =>
  run(async () => {
    const uid = requireAuth(request)
    const { token } = parseInput(deviceTokenSchema, request.data)
    await new DeviceTokensService().register(uid, token)
    return { ok: true }
  }),
)

export const unregisterDevice = onCall((request) =>
  run(async () => {
    const uid = requireAuth(request)
    const { token } = parseInput(deviceTokenSchema, request.data)
    await new DeviceTokensService().unregister(uid, token)
    return { ok: true }
  }),
)

/** Un paiement réussi crée la notification « Cash reçu » du marchand. */
export const onPaymentCreated = onDocumentCreated("transactions/{id}", async (event) => {
  await new RecordCashReceivedService().call(event.params.id)
})

/** Toute nouvelle notification part aussi en push sur les téléphones du destinataire. */
export const onNotificationCreated = onDocumentCreated("notifications/{id}", async (event) => {
  const data = event.data?.data() as NotificationDoc | undefined
  if (data) await new SendPushService().call(event.params.id, data)
})
