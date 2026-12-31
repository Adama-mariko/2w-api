import { FieldValue } from "firebase-admin/firestore"
import { logger } from "firebase-functions/v2"
import { db } from "../../firebase"
import { Collections } from "../../models/collections"
import type { DeviceDoc } from "../../models/device"
import type { NotificationDoc } from "../../models/notification"
import { FirebasePushSender, type PushSender } from "./push_sender"

/**
 * Envoie une notification enregistrée sur les téléphones de son destinataire. Un échec d'envoi
 * ne remet rien en cause : la notification reste dans l'application.
 */
export default class SendPushService {
  constructor(private readonly sender: PushSender = new FirebasePushSender()) {}

  async call(notificationId: string, notification: NotificationDoc): Promise<number> {
    const devicesRef = db.collection(Collections.devices).doc(notification.uid)
    const tokens = ((await devicesRef.get()).data() as DeviceDoc | undefined)?.tokens ?? []
    if (tokens.length === 0) return 0

    try {
      const dead = await this.sender.send(tokens, {
        id: notificationId,
        title: notification.title,
        body: notification.body,
        data: { type: notification.type, notificationId },
      })
      if (dead.length > 0) await devicesRef.update({ tokens: FieldValue.arrayRemove(...dead) })
      return tokens.length - dead.length
    } catch (error) {
      logger.error("Envoi de la notification push impossible", error)
      return 0
    }
  }
}
