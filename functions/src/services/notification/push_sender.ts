import { logger } from "firebase-functions/v2"
import { getMessaging } from "firebase-admin/messaging"

export type PushMessage = {
  /** Identifiant de la notification : deux envois du même identifiant n'en font qu'un sur le téléphone. */
  id: string
  title: string
  body: string
  data: Record<string, string>
}

export interface PushSender {
  /** Envoie aux jetons donnés et renvoie ceux que Firebase refuse définitivement. */
  send(tokens: string[], message: PushMessage): Promise<string[]>
}

const DEAD_TOKEN_CODES = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
])

export class FirebasePushSender implements PushSender {
  async send(tokens: string[], message: PushMessage): Promise<string[]> {
    if (tokens.length === 0) return []

    const response = await getMessaging().sendEachForMulticast({
      tokens,
      notification: { title: message.title, body: message.body },
      data: message.data,
      android: {
        priority: "high",
        collapseKey: message.id,
        notification: { channelId: "payments" },
      },
    })

    const dead: string[] = []
    response.responses.forEach((result, index) => {
      const token = tokens[index]
      if (result.success || !token) return
      const code = result.error?.code ?? "unknown"
      if (DEAD_TOKEN_CODES.has(code)) dead.push(token)
      else logger.warn("Notification push non envoyée", { code })
    })
    return dead
  }
}
