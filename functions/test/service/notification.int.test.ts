import { beforeEach, describe, expect, it } from "vitest"
import { db } from "../../src/firebase"
import { MAX_DEVICES_PER_USER, type DeviceDoc } from "../../src/models/device"
import type { NotificationDoc } from "../../src/models/notification"
import type { TransactionDoc } from "../../src/models/transaction"
import DeviceTokensService from "../../src/services/device/device_tokens.service"
import TopUpService from "../../src/services/admin/top_up.service"
import RecordCashReceivedService from "../../src/services/notification/record_cash_received.service"
import SendPushService from "../../src/services/notification/send_push.service"
import type { PushMessage, PushSender } from "../../src/services/notification/push_sender"
import PayService from "../../src/services/payment/pay.service"
import { clearFirestore, readDoc } from "../helpers/emulator"
import { createUser, createValidatedMerchant, setBalance } from "../helpers/factories"

const token = (n: number) => `token-${String(n).padStart(3, "0")}-abcdefghijklmnopqrstuvwxyz`

class FakeSender implements PushSender {
  calls: { tokens: string[]; message: PushMessage }[] = []
  constructor(
    private readonly dead: string[] = [],
    private readonly failure?: Error,
  ) {}

  send(tokens: string[], message: PushMessage): Promise<string[]> {
    this.calls.push({ tokens, message })
    if (this.failure) return Promise.reject(this.failure)
    return Promise.resolve(this.dead)
  }
}

async function pay(amount = 5_000) {
  const merchant = await createValidatedMerchant()
  const payer = await createUser("Kofi Mensah")
  await setBalance(payer.uid, 50_000)
  const result = await new PayService().call({
    uid: payer.uid,
    merchantCode: merchant.merchantCode,
    amount,
    pin: payer.pin,
    idempotencyKey: `notif-key-${String(amount).padStart(10, "0")}`,
  })
  return { merchant, payer, result }
}

/** Les « Cash reçu » d'un utilisateur (la validation du marchand crée aussi sa propre notification). */
async function notificationsOf(uid: string) {
  const snapshot = await db.collection("notifications").where("uid", "==", uid).get()
  return snapshot.docs
    .map((d) => ({ id: d.id, ...(d.data() as NotificationDoc) }))
    .filter((n) => n.type === "cash_received")
}

describe("RecordCashReceivedService", () => {
  beforeEach(clearFirestore)

  it("crée « Cash reçu + X FCFA » pour le marchand, avec le nom du client et la référence", async () => {
    const { merchant, result } = await pay(5_000)

    expect(await new RecordCashReceivedService().call(result.transactionId)).toBe(true)

    const [notification] = await notificationsOf(merchant.uid)
    expect(notification).toMatchObject({
      id: `cash_${result.transactionId}`,
      type: "cash_received",
      title: "Cash reçu + 5 000 FCFA",
      body: `Paiement de Kofi Mensah · ${result.reference}`,
      read: false,
    })
    const transaction = await readDoc<TransactionDoc>(`transactions/${result.transactionId}`)
    expect(transaction?.notified).toBe(true)
  })

  it("ne notifie pas le client qui a payé", async () => {
    const { payer, result } = await pay()
    await new RecordCashReceivedService().call(result.transactionId)
    expect(await notificationsOf(payer.uid)).toHaveLength(0)
  })

  it("ne crée qu'une notification quand le déclencheur est appelé 6 fois", async () => {
    const { merchant, result } = await pay()
    const service = new RecordCashReceivedService()
    const outcomes = await Promise.all(
      Array.from({ length: 6 }, () => service.call(result.transactionId)),
    )

    expect(outcomes.filter(Boolean)).toHaveLength(1)
    expect(await notificationsOf(merchant.uid)).toHaveLength(1)
  })

  it("ne notifie pas pour un paiement refusé", async () => {
    const merchant = await createValidatedMerchant()
    const payer = await createUser()
    await new PayService()
      .call({
        uid: payer.uid,
        merchantCode: merchant.merchantCode,
        amount: 1_000,
        pin: payer.pin,
        idempotencyKey: "notif-refused-0000001",
      })
      .catch(() => undefined)

    const refused = await db.collection("transactions").where("status", "==", "refused").get()
    expect(refused.size).toBe(1)
    const id = refused.docs[0]?.id ?? ""
    expect(await new RecordCashReceivedService().call(id)).toBe(false)
    expect(await notificationsOf(merchant.uid)).toHaveLength(0)
  })

  it("ne notifie pas pour une recharge", async () => {
    const user = await createUser()
    const topUp = await new TopUpService().call({
      adminUid: "admin-1",
      userUid: user.uid,
      amount: 5_000,
      idempotencyKey: "notif-topup-key-000001",
    })
    expect(await new RecordCashReceivedService().call(topUp.transactionId)).toBe(false)
  })

  it("ignore une transaction qui n'existe pas", async () => {
    expect(await new RecordCashReceivedService().call("inconnue")).toBe(false)
  })
})

describe("SendPushService", () => {
  beforeEach(clearFirestore)

  const notification = (uid: string): NotificationDoc =>
    ({
      uid,
      type: "cash_received",
      title: "Cash reçu + 5 000 FCFA",
      body: "Paiement de Kofi",
    }) as NotificationDoc

  it("envoie sur tous les téléphones du destinataire", async () => {
    const user = await createUser()
    const devices = new DeviceTokensService()
    await devices.register(user.uid, token(1))
    await devices.register(user.uid, token(2))
    const sender = new FakeSender()

    const sent = await new SendPushService(sender).call("n1", notification(user.uid))

    expect(sent).toBe(2)
    expect(sender.calls).toHaveLength(1)
    expect(sender.calls[0]?.tokens).toEqual([token(1), token(2)])
    expect(sender.calls[0]?.message).toMatchObject({
      id: "n1",
      title: "Cash reçu + 5 000 FCFA",
      data: { type: "cash_received", notificationId: "n1" },
    })
  })

  it("n'envoie rien quand l'utilisateur n'a aucun téléphone enregistré", async () => {
    const user = await createUser()
    const sender = new FakeSender()
    expect(await new SendPushService(sender).call("n1", notification(user.uid))).toBe(0)
    expect(sender.calls).toHaveLength(0)
  })

  it("retire les jetons que Firebase refuse", async () => {
    const user = await createUser()
    const devices = new DeviceTokensService()
    await devices.register(user.uid, token(1))
    await devices.register(user.uid, token(2))

    const sent = await new SendPushService(new FakeSender([token(1)])).call(
      "n1",
      notification(user.uid),
    )

    expect(sent).toBe(1)
    expect((await readDoc<DeviceDoc>(`devices/${user.uid}`))?.tokens).toEqual([token(2)])
  })

  it("ne fait pas échouer le déclencheur quand l'envoi plante", async () => {
    const user = await createUser()
    await new DeviceTokensService().register(user.uid, token(1))
    const sender = new FakeSender([], new Error("FCM indisponible"))

    await expect(new SendPushService(sender).call("n1", notification(user.uid))).resolves.toBe(0)
    expect((await readDoc<DeviceDoc>(`devices/${user.uid}`))?.tokens).toEqual([token(1)])
  })
})

describe("DeviceTokensService", () => {
  beforeEach(clearFirestore)

  it("enregistre un jeton une seule fois", async () => {
    const user = await createUser()
    const devices = new DeviceTokensService()
    await devices.register(user.uid, token(1))
    await devices.register(user.uid, token(1))
    expect((await readDoc<DeviceDoc>(`devices/${user.uid}`))?.tokens).toEqual([token(1)])
  })

  it("garde les 5 jetons les plus récents", async () => {
    const user = await createUser()
    const devices = new DeviceTokensService()
    for (let i = 1; i <= MAX_DEVICES_PER_USER + 2; i += 1)
      await devices.register(user.uid, token(i))

    expect((await readDoc<DeviceDoc>(`devices/${user.uid}`))?.tokens).toEqual([
      token(3),
      token(4),
      token(5),
      token(6),
      token(7),
    ])
  })

  it("retire un jeton à la déconnexion, même s'il n'existait pas", async () => {
    const user = await createUser()
    const devices = new DeviceTokensService()
    await devices.register(user.uid, token(1))
    await devices.register(user.uid, token(2))
    await devices.unregister(user.uid, token(1))
    await devices.unregister(user.uid, token(9))
    await devices.unregister("sans-appareil", token(1))

    expect((await readDoc<DeviceDoc>(`devices/${user.uid}`))?.tokens).toEqual([token(2)])
  })

  it("garde séparés les jetons de deux utilisateurs", async () => {
    const [a, b] = [await createUser("A"), await createUser("B")]
    const devices = new DeviceTokensService()
    await devices.register(a.uid, token(1))
    await devices.register(b.uid, token(2))
    expect((await readDoc<DeviceDoc>(`devices/${a.uid}`))?.tokens).toEqual([token(1)])
    expect((await readDoc<DeviceDoc>(`devices/${b.uid}`))?.tokens).toEqual([token(2)])
  })
})
