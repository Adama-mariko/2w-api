import { beforeEach, describe, expect, it } from "vitest"
import { PinChangeRequiredException } from "../../src/exceptions/auth/pin_change_required.exception"
import { PinIncorrectException } from "../../src/exceptions/auth/pin_incorrect.exception"
import { AccountBlockedException } from "../../src/exceptions/auth/account_blocked.exception"
import { CannotBlockSelfException } from "../../src/exceptions/user/cannot_block_self.exception"
import { UserNotFoundException } from "../../src/exceptions/user/user_not_found.exception"
import { auth, db } from "../../src/firebase"
import type { NotificationDoc } from "../../src/models/notification"
import type { SecretDoc, UserDoc } from "../../src/models/user"
import type { MonthlySpendDoc, TransactionDoc } from "../../src/models/transaction"
import LoginService from "../../src/services/auth/login.service"
import ChangePinService from "../../src/services/auth/change_pin.service"
import ResetPinService from "../../src/services/admin/reset_pin.service"
import RevokeSessionsService from "../../src/services/admin/revoke_sessions.service"
import SetUserBlockedService from "../../src/services/admin/set_user_blocked.service"
import TopUpService, { type TopUpParams } from "../../src/services/admin/top_up.service"
import GetLimitsService from "../../src/services/admin/get_limits.service"
import PayService from "../../src/services/payment/pay.service"
import { monthKey } from "../../src/utils/time"
import { catchError, clearFirestore, readDoc } from "../helpers/emulator"
import { createUser, createValidatedMerchant, getBalance } from "../helpers/factories"

const adminUid = "admin-1"
let keyCounter = 0
const newKey = () => `topup-${String(++keyCounter).padStart(8, "0")}-abcdefgh`

const topUp = (uid: string, amount: number, idempotencyKey = newKey()) =>
  new TopUpService().call({ adminUid, userUid: uid, amount, idempotencyKey } satisfies TopUpParams)

describe("topUp", () => {
  beforeEach(clearFirestore)

  it("crédite le compte, trace la recharge et notifie l'utilisateur", async () => {
    const user = await createUser()
    const result = await topUp(user.uid, 20_000)

    expect(result).toMatchObject({ amount: 20_000, newBalance: 20_000, replayed: false })
    expect(result.reference).toMatch(/^TX-[0-9A-F]{6}$/)
    expect(await getBalance(user.uid)).toBe(20_000)

    const transaction = await readDoc<TransactionDoc>(`transactions/${result.transactionId}`)
    expect(transaction).toMatchObject({
      type: "topup",
      status: "success",
      amount: 20_000,
      recipientUid: user.uid,
      recipientBalanceAfter: 20_000,
      adminUid,
      payerUid: null,
      participants: [user.uid],
    })

    const notifications = await db.collection("notifications").where("uid", "==", user.uid).get()
    expect(notifications.docs.map((d) => (d.data() as NotificationDoc).type)).toEqual(["topup"])
  })

  it("cumule les recharges", async () => {
    const user = await createUser()
    await topUp(user.uid, 10_000)
    await topUp(user.uid, 5_000)
    expect(await getBalance(user.uid)).toBe(15_000)
  })

  it("ne crédite qu'une fois quand la même recharge est rejouée ou cliquée 6 fois", async () => {
    const user = await createUser()
    const key = newKey()
    const results = await Promise.all(Array.from({ length: 6 }, () => topUp(user.uid, 7_000, key)))

    expect(await getBalance(user.uid)).toBe(7_000)
    expect(new Set(results.map((r) => r.reference)).size).toBe(1)
    expect(results.filter((r) => !r.replayed)).toHaveLength(1)
    const topups = await db.collection("transactions").where("type", "==", "topup").get()
    expect(topups.size).toBe(1)
  })

  it("ne compte pas dans le plafond mensuel", async () => {
    const user = await createUser()
    await topUp(user.uid, 90_000)
    const spend = await readDoc<MonthlySpendDoc>(`monthlySpend/${user.uid}_${monthKey(new Date())}`)
    expect(spend).toBeUndefined()
  })

  it("permet ensuite de payer avec l'argent reçu", async () => {
    const merchant = await createValidatedMerchant()
    const user = await createUser()
    await topUp(user.uid, 6_000)
    await new PayService().call({
      uid: user.uid,
      merchantCode: merchant.merchantCode,
      amount: 6_000,
      pin: user.pin,
      idempotencyKey: newKey().padEnd(20, "x"),
    })
    expect(await getBalance(user.uid)).toBe(0)
    expect(await getBalance(merchant.uid)).toBe(6_000)
  })

  it("refuse un utilisateur inconnu sans rien écrire", async () => {
    expect(await catchError(topUp("inconnu", 1_000))).toBeInstanceOf(UserNotFoundException)
    expect((await db.collection("transactions").get()).size).toBe(0)
    expect((await db.collection("notifications").get()).size).toBe(0)
  })
})

describe("resetPin", () => {
  beforeEach(clearFirestore)

  it("donne un PIN temporaire de 4 chiffres, avec obligation de le changer", async () => {
    const user = await createUser()
    const { temporaryPin } = await new ResetPinService().call(user.uid)

    expect(temporaryPin).toMatch(/^\d{4}$/)
    expect((await readDoc<UserDoc>(`users/${user.uid}`))?.mustChangePin).toBe(true)

    const session = await new LoginService().call({ phone: user.phone, pin: temporaryPin })
    expect(session).toMatchObject({ mustChangePin: true })
  })

  it("remplace l'ancien PIN", async () => {
    const user = await createUser("Kofi", "1234")
    let temporaryPin = "1234"
    while (temporaryPin === "1234") {
      temporaryPin = (await new ResetPinService().call(user.uid)).temporaryPin
    }
    const error = await catchError(new LoginService().call({ phone: user.phone, pin: "1234" }))
    expect(error).toBeInstanceOf(PinIncorrectException)
  })

  it("lève le blocage de 15 minutes et remet les essais à zéro", async () => {
    const user = await createUser()
    for (let i = 0; i < 3; i += 1) {
      await catchError(new LoginService().call({ phone: user.phone, pin: "9999" }))
    }
    expect((await readDoc<SecretDoc>(`secrets/${user.uid}`))?.lockedUntil).not.toBeNull()

    const { temporaryPin } = await new ResetPinService().call(user.uid)
    const secret = await readDoc<SecretDoc>(`secrets/${user.uid}`)
    expect(secret).toMatchObject({ pinAttempts: 0, lockedUntil: null })
    await expect(
      new LoginService().call({ phone: user.phone, pin: temporaryPin }),
    ).resolves.toBeDefined()
  })

  it("empêche de payer tant que le nouveau PIN n'est pas choisi, puis rend la main", async () => {
    const merchant = await createValidatedMerchant()
    const user = await createUser()
    await topUp(user.uid, 5_000)
    const { temporaryPin } = await new ResetPinService().call(user.uid)
    const pay = (pin: string) =>
      new PayService().call({
        uid: user.uid,
        merchantCode: merchant.merchantCode,
        amount: 1_000,
        pin,
        idempotencyKey: newKey().padEnd(20, "y"),
      })

    expect(await catchError(pay(temporaryPin))).toBeInstanceOf(PinChangeRequiredException)

    await new ChangePinService().call({ uid: user.uid, currentPin: temporaryPin, newPin: "4321" })
    await expect(pay("4321")).resolves.toMatchObject({ newBalance: 4_000 })
  })

  it("refuse un utilisateur inconnu", async () => {
    expect(await catchError(new ResetPinService().call("inconnu"))).toBeInstanceOf(
      UserNotFoundException,
    )
  })
})

describe("setUserBlocked", () => {
  beforeEach(clearFirestore)

  it("bloque un compte : connexion et paiement refusés", async () => {
    const merchant = await createValidatedMerchant()
    const user = await createUser()
    await topUp(user.uid, 5_000)

    await new SetUserBlockedService().call({ adminUid, userUid: user.uid, blocked: true })

    expect((await readDoc<UserDoc>(`users/${user.uid}`))?.blocked).toBe(true)
    expect(
      await catchError(new LoginService().call({ phone: user.phone, pin: user.pin })),
    ).toBeInstanceOf(AccountBlockedException)
    expect(
      await catchError(
        new PayService().call({
          uid: user.uid,
          merchantCode: merchant.merchantCode,
          amount: 1_000,
          pin: user.pin,
          idempotencyKey: newKey().padEnd(20, "z"),
        }),
      ),
    ).toBeInstanceOf(AccountBlockedException)
    expect(await getBalance(user.uid)).toBe(5_000)
  })

  it("coupe les sessions ouvertes au blocage", async () => {
    const user = await createUser()
    await auth.createUser({ uid: user.uid })
    const before = (await auth.getUser(user.uid)).tokensValidAfterTime
    await new Promise((resolve) => setTimeout(resolve, 1_100))

    await new SetUserBlockedService().call({ adminUid, userUid: user.uid, blocked: true })

    const after = (await auth.getUser(user.uid)).tokensValidAfterTime
    expect(after).not.toBe(before)
  })

  it("débloque un compte", async () => {
    const user = await createUser()
    await new SetUserBlockedService().call({ adminUid, userUid: user.uid, blocked: true })
    await new SetUserBlockedService().call({ adminUid, userUid: user.uid, blocked: false })

    await expect(
      new LoginService().call({ phone: user.phone, pin: user.pin }),
    ).resolves.toBeDefined()
  })

  it("bloque un marchand : il ne reçoit plus de paiement", async () => {
    const merchant = await createValidatedMerchant()
    const payer = await createUser("Ama")
    await topUp(payer.uid, 5_000)
    await new SetUserBlockedService().call({ adminUid, userUid: merchant.uid, blocked: true })

    const error = await catchError(
      new PayService().call({
        uid: payer.uid,
        merchantCode: merchant.merchantCode,
        amount: 1_000,
        pin: payer.pin,
        idempotencyKey: newKey().padEnd(20, "m"),
      }),
    )
    expect((error as { id?: string }).id).toBe("merchant_not_found")
    expect(await getBalance(payer.uid)).toBe(5_000)
  })

  it("refuse que l'admin se bloque lui-même ou bloque un inconnu", async () => {
    const service = new SetUserBlockedService()
    expect(
      await catchError(service.call({ adminUid, userUid: adminUid, blocked: true })),
    ).toBeInstanceOf(CannotBlockSelfException)
    expect(
      await catchError(service.call({ adminUid, userUid: "inconnu", blocked: true })),
    ).toBeInstanceOf(UserNotFoundException)
  })
})

describe("getLimits", () => {
  beforeEach(clearFirestore)

  it("renvoie les plafonds par défaut de la V1 quand config/limits n'existe pas", async () => {
    expect(await new GetLimitsService().call()).toEqual({
      maxPerPayment: 100_000,
      maxPerMonth: 500_000,
    })
  })

  it("renvoie les plafonds de config/limits, et complète avec les valeurs par défaut", async () => {
    await db.doc("config/limits").set({ maxPerPayment: 50_000, maxPerMonth: 200_000 })
    expect(await new GetLimitsService().call()).toEqual({
      maxPerPayment: 50_000,
      maxPerMonth: 200_000,
    })
    await db.doc("config/limits").set({ maxPerPayment: 70_000 })
    expect(await new GetLimitsService().call()).toEqual({
      maxPerPayment: 70_000,
      maxPerMonth: 500_000,
    })
  })
})

describe("revokeAdminSessions", () => {
  it("révoque les sessions du compte admin et pas celles des autres", async () => {
    const admin = await auth.createUser({ uid: "admin-sessions", email: "a@2w.test" })
    const other = await auth.createUser({ uid: "other-sessions", email: "b@2w.test" })
    const before = new Date(admin.tokensValidAfterTime ?? 0).getTime()

    await new Promise((resolve) => setTimeout(resolve, 1100))
    await new RevokeSessionsService().call(admin.uid)

    const adminAfter = await auth.getUser(admin.uid)
    const otherAfter = await auth.getUser(other.uid)
    expect(new Date(adminAfter.tokensValidAfterTime ?? 0).getTime()).toBeGreaterThan(before)
    expect(otherAfter.tokensValidAfterTime).toBe(other.tokensValidAfterTime)
  })
})
