import { beforeEach, describe, expect, it } from "vitest"
import { AccountBlockedException } from "../../src/exceptions/auth/account_blocked.exception"
import { AccountLockedException } from "../../src/exceptions/auth/account_locked.exception"
import { PinChangeRequiredException } from "../../src/exceptions/auth/pin_change_required.exception"
import { PinIncorrectException } from "../../src/exceptions/auth/pin_incorrect.exception"
import { MerchantNotFoundException } from "../../src/exceptions/merchant/merchant_not_found.exception"
import { AmountTooHighException } from "../../src/exceptions/payment/amount_too_high.exception"
import { InsufficientFundsException } from "../../src/exceptions/payment/insufficient_funds.exception"
import { MonthlyCapReachedException } from "../../src/exceptions/payment/monthly_cap_reached.exception"
import { SelfPaymentException } from "../../src/exceptions/payment/self_payment.exception"
import { db } from "../../src/firebase"
import type { MonthlySpendDoc, TransactionDoc } from "../../src/models/transaction"
import PayService, { type PayParams } from "../../src/services/payment/pay.service"
import { monthKey } from "../../src/utils/time"
import { catchError, clearFirestore, readDoc } from "../helpers/emulator"
import { createUser, createValidatedMerchant, getBalance, setBalance } from "../helpers/factories"

let keyCounter = 0
const newKey = () => `key-${String(++keyCounter).padStart(8, "0")}-abcdefgh`

async function setup(balance = 20_000) {
  const merchant = await createValidatedMerchant()
  const payer = await createUser("Kofi Mensah")
  await setBalance(payer.uid, balance)
  const pay = (overrides: Partial<PayParams> = {}) =>
    new PayService().call({
      uid: payer.uid,
      merchantCode: merchant.merchantCode,
      amount: 5_000,
      pin: payer.pin,
      idempotencyKey: newKey(),
      ...overrides,
    })
  return { merchant, payer, pay }
}

async function transactions(status?: string) {
  const snapshot = await db.collection("transactions").get()
  return snapshot.docs
    .map((d) => d.data() as TransactionDoc)
    .filter((t) => !status || t.status === status)
}

describe("pay", () => {
  beforeEach(clearFirestore)

  describe("paiement réussi", () => {
    it("débite le client, crédite le marchand et renvoie le reçu", async () => {
      const { merchant, payer, pay } = await setup(20_000)
      const result = await pay({ amount: 5_000 })

      expect(result).toMatchObject({
        amount: 5_000,
        payerName: "Kofi Mensah",
        merchantName: "Boutique Ama",
        merchantCode: "2W-WW001",
        newBalance: 15_000,
        replayed: false,
      })
      expect(result.reference).toMatch(/^TX-[0-9A-F]{6}$/)
      expect(await getBalance(payer.uid)).toBe(15_000)
      expect(await getBalance(merchant.uid)).toBe(5_000)
    })

    it("consigne la transaction pour l'historique des deux parties", async () => {
      const { merchant, payer, pay } = await setup()
      await pay({ amount: 5_000 })

      const [transaction] = await transactions("success")
      expect(transaction).toMatchObject({
        type: "qr_payment",
        status: "success",
        reason: null,
        amount: 5_000,
        fee: 0,
        payerUid: payer.uid,
        merchantUid: merchant.uid,
        payerBalanceAfter: 15_000,
        merchantBalanceAfter: 5_000,
        notified: false,
      })
      expect(transaction?.participants.sort()).toEqual([merchant.uid, payer.uid].sort())
    })

    it("compte le paiement dans le cumul du mois", async () => {
      const { payer, pay } = await setup()
      await pay({ amount: 5_000 })
      await pay({ amount: 2_000 })

      const spend = await readDoc<MonthlySpendDoc>(
        `monthlySpend/${payer.uid}_${monthKey(new Date())}`,
      )
      expect(spend?.total).toBe(7_000)
    })

    it("accepte exactement le plafond par paiement et le solde entier", async () => {
      const { payer, pay } = await setup(100_000)
      await pay({ amount: 100_000 })
      expect(await getBalance(payer.uid)).toBe(0)
    })
  })

  describe("PIN", () => {
    it("refuse un mauvais PIN, ne débite rien et consigne la tentative", async () => {
      const { payer, pay } = await setup()
      const error = await catchError(pay({ pin: "0000" }))

      expect(error).toBeInstanceOf(PinIncorrectException)
      expect((error as PinIncorrectException).extras).toEqual({ attemptsLeft: 2 })
      expect(await getBalance(payer.uid)).toBe(20_000)

      const [refused] = await transactions("refused")
      expect(refused).toMatchObject({ reason: "wrong_pin", amount: 5_000, payerUid: payer.uid })
      expect(await transactions("success")).toHaveLength(0)
    })

    it("bloque le compte au 3e PIN faux, même dans un paiement", async () => {
      const { pay } = await setup()
      await catchError(pay({ pin: "0000" }))
      await catchError(pay({ pin: "0000" }))
      expect(await catchError(pay({ pin: "0000" }))).toBeInstanceOf(AccountLockedException)

      // Le bon PIN est refusé pendant le blocage.
      expect(await catchError(pay())).toBeInstanceOf(AccountLockedException)

      const reasons = (await transactions("refused")).map((t) => t.reason).sort()
      expect(reasons).toEqual(["account_locked", "account_locked", "wrong_pin", "wrong_pin"])
    })

    it("refuse tant que le PIN réinitialisé par l'admin n'a pas été changé", async () => {
      const { payer, pay } = await setup()
      await db.doc(`users/${payer.uid}`).update({ mustChangePin: true })

      expect(await catchError(pay())).toBeInstanceOf(PinChangeRequiredException)
      expect(await getBalance(payer.uid)).toBe(20_000)
      expect((await transactions("refused"))[0]?.reason).toBe("pin_change_required")
    })
  })

  describe("refus", () => {
    it("refuse un compte bloqué par l'administrateur", async () => {
      const { payer, pay } = await setup()
      await db.doc(`users/${payer.uid}`).update({ blocked: true })

      expect(await catchError(pay())).toBeInstanceOf(AccountBlockedException)
      expect(await getBalance(payer.uid)).toBe(20_000)
    })

    it("refuse un solde insuffisant et dit le solde disponible", async () => {
      const { payer, pay } = await setup(20_000)
      const error = await catchError(pay({ amount: 25_000 }))

      expect(error).toBeInstanceOf(InsufficientFundsException)
      expect((error as InsufficientFundsException).extras).toEqual({
        amount: 25_000,
        balance: 20_000,
      })
      expect(await getBalance(payer.uid)).toBe(20_000)
      expect((await transactions("refused"))[0]?.reason).toBe("insufficient_funds")
    })

    it("refuse un montant au-dessus de 100 000 FCFA, même avec le solde", async () => {
      const { payer, pay } = await setup(500_000)
      const error = await catchError(pay({ amount: 150_000 }))

      expect(error).toBeInstanceOf(AmountTooHighException)
      expect((error as AmountTooHighException).extras).toEqual({
        amount: 150_000,
        maxPerPayment: 100_000,
      })
      expect(await getBalance(payer.uid)).toBe(500_000)
    })

    it("refuse un ID inconnu", async () => {
      const { pay } = await setup()
      const error = await catchError(pay({ merchantCode: "2W-WW099" }))
      expect(error).toBeInstanceOf(MerchantNotFoundException)
      expect((await transactions("refused"))[0]).toMatchObject({
        reason: "merchant_not_found",
        merchantCode: "2W-WW099",
      })
    })

    it("refuse un marchand suspendu ou dont le compte est bloqué", async () => {
      const { merchant, payer, pay } = await setup()

      await db.doc(`merchants/${merchant.uid}`).update({ status: "suspended" })
      expect(await catchError(pay())).toBeInstanceOf(MerchantNotFoundException)

      await db.doc(`merchants/${merchant.uid}`).update({ status: "validated" })
      await db.doc(`users/${merchant.uid}`).update({ blocked: true })
      expect(await catchError(pay())).toBeInstanceOf(MerchantNotFoundException)

      expect(await getBalance(payer.uid)).toBe(20_000)
      expect(await getBalance(merchant.uid)).toBe(0)
    })

    it("refuse de payer sa propre boutique", async () => {
      const { merchant } = await setup()
      await setBalance(merchant.uid, 10_000)
      const error = await catchError(
        new PayService().call({
          uid: merchant.uid,
          merchantCode: merchant.merchantCode,
          amount: 1_000,
          pin: merchant.pin,
          idempotencyKey: newKey(),
        }),
      )
      expect(error).toBeInstanceOf(SelfPaymentException)
      expect(await getBalance(merchant.uid)).toBe(10_000)
    })

    it("ne compte pas les tentatives refusées dans le plafond mensuel", async () => {
      const { payer, pay } = await setup(20_000)
      await catchError(pay({ amount: 25_000 }))
      await catchError(pay({ pin: "0000" }))

      const spend = await readDoc(`monthlySpend/${payer.uid}_${monthKey(new Date())}`)
      expect(spend).toBeUndefined()
    })
  })

  describe("plafond mensuel", () => {
    const month = monthKey(new Date())

    it("refuse au-delà de 500 000 FCFA et dit ce qu'il reste", async () => {
      const { payer, pay } = await setup(200_000)
      await db
        .doc(`monthlySpend/${payer.uid}_${month}`)
        .set({ uid: payer.uid, month, total: 488_000 })

      const error = await catchError(pay({ amount: 20_000 }))
      expect(error).toBeInstanceOf(MonthlyCapReachedException)
      expect((error as MonthlyCapReachedException).extras).toEqual({
        paidThisMonth: 488_000,
        maxPerMonth: 500_000,
        remaining: 12_000,
      })

      await expect(pay({ amount: 12_000 })).resolves.toMatchObject({ amount: 12_000 })
      expect(await catchError(pay({ amount: 1_000 }))).toBeInstanceOf(MonthlyCapReachedException)
    })

    it("repart de zéro quand le mois change", async () => {
      const { payer, pay } = await setup(200_000)
      await db
        .doc(`monthlySpend/${payer.uid}_2020-01`)
        .set({ uid: payer.uid, month: "2020-01", total: 500_000 })

      await expect(pay({ amount: 50_000 })).resolves.toMatchObject({ amount: 50_000 })
    })

    it("ne compte pas ce que le marchand reçoit", async () => {
      const { merchant, payer, pay } = await setup(100_000)
      await pay({ amount: 90_000 })

      expect(await readDoc(`monthlySpend/${merchant.uid}_${month}`)).toBeUndefined()
      expect((await readDoc<MonthlySpendDoc>(`monthlySpend/${payer.uid}_${month}`))?.total).toBe(
        90_000,
      )
    })

    it("lit les plafonds dans config/limits", async () => {
      const { pay } = await setup(100_000)
      await db.doc("config/limits").set({ maxPerPayment: 3_000, maxPerMonth: 5_000 })

      expect(await catchError(pay({ amount: 4_000 }))).toBeInstanceOf(AmountTooHighException)
      await pay({ amount: 3_000 })
      expect(await catchError(pay({ amount: 3_000 }))).toBeInstanceOf(MonthlyCapReachedException)
    })
  })

  describe("double paiement", () => {
    it("ne débite qu'une fois quand la même demande est rejouée", async () => {
      const { payer, pay } = await setup()
      const idempotencyKey = newKey()

      const first = await pay({ idempotencyKey })
      const second = await pay({ idempotencyKey })

      expect(second).toMatchObject({
        reference: first.reference,
        replayed: true,
        newBalance: 15_000,
      })
      expect(await getBalance(payer.uid)).toBe(15_000)
      expect(await transactions("success")).toHaveLength(1)
    })

    it("ne débite qu'une fois quand 8 clics arrivent en même temps", async () => {
      const { merchant, payer, pay } = await setup()
      const idempotencyKey = newKey()

      const results = await Promise.all(Array.from({ length: 8 }, () => pay({ idempotencyKey })))

      expect(new Set(results.map((r) => r.reference)).size).toBe(1)
      expect(await getBalance(payer.uid)).toBe(15_000)
      expect(await getBalance(merchant.uid)).toBe(5_000)
      expect(await transactions("success")).toHaveLength(1)
      const spend = await readDoc<MonthlySpendDoc>(
        `monthlySpend/${payer.uid}_${monthKey(new Date())}`,
      )
      expect(spend?.total).toBe(5_000)
    })

    it("traite comme deux paiements deux demandes de clés différentes", async () => {
      const { payer, pay } = await setup()
      await pay()
      await pay()
      expect(await getBalance(payer.uid)).toBe(10_000)
    })
  })

  describe("concurrence", () => {
    it("ne laisse jamais le solde devenir négatif", async () => {
      const { merchant, payer, pay } = await setup(10_000)

      const results = await Promise.allSettled(
        Array.from({ length: 6 }, () => pay({ amount: 4_000 })),
      )

      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2)
      expect(await getBalance(payer.uid)).toBe(2_000)
      expect(await getBalance(merchant.uid)).toBe(8_000)
      expect(await transactions("success")).toHaveLength(2)
      expect(await transactions("refused")).toHaveLength(4)
    })

    it("respecte le plafond mensuel même avec des paiements simultanés", async () => {
      const { payer, pay } = await setup(100_000)
      await db.doc("config/limits").set({ maxPerPayment: 100_000, maxPerMonth: 10_000 })

      const results = await Promise.allSettled(
        Array.from({ length: 6 }, () => pay({ amount: 4_000 })),
      )

      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2)
      const spend = await readDoc<MonthlySpendDoc>(
        `monthlySpend/${payer.uid}_${monthKey(new Date())}`,
      )
      expect(spend?.total).toBe(8_000)
    })

    it("garde la somme des soldes constante", async () => {
      const { merchant, payer, pay } = await setup(50_000)
      await Promise.allSettled(Array.from({ length: 10 }, () => pay({ amount: 7_000 })))

      expect((await getBalance(payer.uid)) + (await getBalance(merchant.uid))).toBe(50_000)
    })
  })
})
