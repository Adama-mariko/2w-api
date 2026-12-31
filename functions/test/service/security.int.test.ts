import { beforeEach, describe, expect, it } from "vitest"
import { AccountLockedException } from "../../src/exceptions/auth/account_locked.exception"
import { PinIncorrectException } from "../../src/exceptions/auth/pin_incorrect.exception"
import { IdempotencyKeyReusedException } from "../../src/exceptions/common/idempotency_key_reused.exception"
import { db } from "../../src/firebase"
import TopUpService from "../../src/services/admin/top_up.service"
import LoginService from "../../src/services/auth/login.service"
import PayService from "../../src/services/payment/pay.service"
import { catchError, clearFirestore } from "../helpers/emulator"
import { createUser, createValidatedMerchant, getBalance, setBalance } from "../helpers/factories"

describe("sécurité : essais de PIN en parallèle", () => {
  beforeEach(clearFirestore)

  it("ne laisse tester que 3 PIN faux, même avec 12 essais simultanés", async () => {
    const user = await createUser("Kofi", "1234")
    const guesses = [
      "0000",
      "1111",
      "2222",
      "3333",
      "4444",
      "5555",
      "6666",
      "7777",
      "8888",
      "9999",
      "1235",
      "4321",
    ]

    const results = await Promise.all(
      guesses.map((pin) => catchError(new LoginService().call({ phone: user.phone, pin }))),
    )

    // 3 essais comptent (les 2 premiers « incorrect », le 3e déclenche le blocage), les 9 autres
    // trouvent le compte déjà bloqué sans que leur PIN soit même comparé.
    expect(results.filter((r) => r === null)).toHaveLength(0)
    expect(results.filter((r) => r instanceof PinIncorrectException)).toHaveLength(2)
    expect(results.filter((r) => r instanceof AccountLockedException)).toHaveLength(10)

    // Le bon PIN, essayé ensuite, ne passe pas non plus.
    expect(
      await catchError(new LoginService().call({ phone: user.phone, pin: "1234" })),
    ).toBeInstanceOf(AccountLockedException)
  })

  it("garde le compte bloqué même avec le bon PIN", async () => {
    const user = await createUser("Kofi", "1234")
    for (let i = 0; i < 3; i += 1) {
      await catchError(new LoginService().call({ phone: user.phone, pin: "0000" }))
    }
    expect(
      await catchError(new LoginService().call({ phone: user.phone, pin: "1234" })),
    ).toBeInstanceOf(AccountLockedException)
  })
})

describe("sécurité : clé d'idempotence", () => {
  beforeEach(clearFirestore)

  async function setup() {
    const merchant = await createValidatedMerchant("Boutique A")
    const other = await createValidatedMerchant("Boutique B")
    const payer = await createUser("Kofi")
    await setBalance(payer.uid, 50_000)
    const pay = (overrides: Partial<Parameters<PayService["call"]>[0]> = {}) =>
      new PayService().call({
        uid: payer.uid,
        merchantCode: merchant.merchantCode,
        amount: 5_000,
        pin: payer.pin,
        idempotencyKey: "reused-key-0000000001",
        ...overrides,
      })
    return { merchant, other, payer, pay }
  }

  it("refuse la même clé avec un autre montant, sans rien débiter de plus", async () => {
    const { payer, pay } = await setup()
    await pay()
    expect(await catchError(pay({ amount: 9_000 }))).toBeInstanceOf(IdempotencyKeyReusedException)
    expect(await getBalance(payer.uid)).toBe(45_000)
  })

  it("refuse la même clé avec un autre marchand", async () => {
    const { other, payer, pay } = await setup()
    await pay()
    expect(await catchError(pay({ merchantCode: other.merchantCode }))).toBeInstanceOf(
      IdempotencyKeyReusedException,
    )
    expect(await getBalance(other.uid)).toBe(0)
    expect(await getBalance(payer.uid)).toBe(45_000)
  })

  it("garde le rejeu identique valide", async () => {
    const { pay } = await setup()
    const first = await pay()
    expect(await pay()).toMatchObject({ reference: first.reference, replayed: true })
  })

  it("ne mélange pas les clés de deux utilisateurs", async () => {
    const { merchant, pay } = await setup()
    const second = await createUser("Ama")
    await setBalance(second.uid, 10_000)
    await pay()
    await expect(
      new PayService().call({
        uid: second.uid,
        merchantCode: merchant.merchantCode,
        amount: 5_000,
        pin: second.pin,
        idempotencyKey: "reused-key-0000000001",
      }),
    ).resolves.toMatchObject({ replayed: false, newBalance: 5_000 })
  })

  it("refuse une recharge rejouée avec un autre montant ou un autre compte", async () => {
    const [a, b] = [await createUser("A"), await createUser("B")]
    const topUp = (userUid: string, amount: number) =>
      new TopUpService().call({
        adminUid: "admin-1",
        userUid,
        amount,
        idempotencyKey: "topup-reused-key-0001",
      })

    await topUp(a.uid, 10_000)
    expect(await catchError(topUp(a.uid, 20_000))).toBeInstanceOf(IdempotencyKeyReusedException)
    expect(await catchError(topUp(b.uid, 10_000))).toBeInstanceOf(IdempotencyKeyReusedException)
    expect(await getBalance(a.uid)).toBe(10_000)
    expect(await getBalance(b.uid)).toBe(0)
    expect((await db.collection("transactions").where("type", "==", "topup").get()).size).toBe(1)
  })
})
