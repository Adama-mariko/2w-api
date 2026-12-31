import { Timestamp } from "firebase-admin/firestore"
import { beforeEach, describe, expect, it } from "vitest"
import { db } from "../../src/firebase"
import type { MerchantDoc } from "../../src/models/merchant"
import type { TransactionDoc } from "../../src/models/transaction"
import TopUpService from "../../src/services/admin/top_up.service"
import PayService from "../../src/services/payment/pay.service"
import AdminStatsService from "../../src/services/stats/admin_stats.service"
import MerchantStatsService from "../../src/services/stats/merchant_stats.service"
import { clearFirestore, readDoc } from "../helpers/emulator"
import {
  createPendingMerchant,
  createUser,
  createValidatedMerchant,
  setBalance,
} from "../helpers/factories"

// Mercredi 16 décembre 2026, 15 h (UTC+0 à Lomé). Lundi = le 14, début du mois = le 1er.
const NOW = new Date("2026-12-16T15:00:00Z")
let counter = 0

type Seed = {
  merchantUid: string
  amount: number
  at: string
  status?: "success" | "refused"
  type?: "qr_payment" | "topup"
}

async function seed({ merchantUid, amount, at, status = "success", type = "qr_payment" }: Seed) {
  counter += 1
  const doc: Partial<TransactionDoc> = {
    type,
    status,
    amount,
    merchantUid,
    reference: `TX-${String(counter).padStart(6, "0")}`,
    createdAt: Timestamp.fromDate(new Date(at)),
  }
  await db.collection("transactions").add(doc)
}

describe("stats marchand", () => {
  beforeEach(clearFirestore)

  it("renvoie zéro partout pour un marchand sans vente", async () => {
    const merchant = await createValidatedMerchant()
    const zero = { count: 0, total: 0 }
    expect(await new MerchantStatsService().call(merchant.uid, NOW)).toEqual({
      today: zero,
      week: zero,
      month: zero,
    })
  })

  it("répartit les ventes entre jour, semaine (depuis lundi) et mois", async () => {
    const merchant = await createValidatedMerchant()
    const uid = merchant.uid
    await seed({ merchantUid: uid, amount: 1_000, at: "2026-12-16T00:00:00Z" }) // aujourd'hui, pile à minuit
    await seed({ merchantUid: uid, amount: 2_000, at: "2026-12-16T14:59:00Z" }) // aujourd'hui
    await seed({ merchantUid: uid, amount: 4_000, at: "2026-12-14T00:00:00Z" }) // lundi, pile
    await seed({ merchantUid: uid, amount: 8_000, at: "2026-12-13T23:59:59Z" }) // dimanche : hors semaine
    await seed({ merchantUid: uid, amount: 16_000, at: "2026-12-01T00:00:00Z" }) // 1er du mois
    await seed({ merchantUid: uid, amount: 32_000, at: "2026-11-30T23:59:59Z" }) // mois précédent

    expect(await new MerchantStatsService().call(uid, NOW)).toEqual({
      today: { count: 2, total: 3_000 },
      week: { count: 3, total: 7_000 },
      month: { count: 5, total: 31_000 },
    })
  })

  it("ignore les paiements refusés et les ventes des autres marchands", async () => {
    const merchant = await createValidatedMerchant("Boutique A")
    const other = await createValidatedMerchant("Boutique B")
    await seed({ merchantUid: merchant.uid, amount: 5_000, at: "2026-12-16T10:00:00Z" })
    await seed({
      merchantUid: merchant.uid,
      amount: 9_000,
      at: "2026-12-16T11:00:00Z",
      status: "refused",
    })
    await seed({ merchantUid: other.uid, amount: 7_000, at: "2026-12-16T12:00:00Z" })

    const stats = await new MerchantStatsService().call(merchant.uid, NOW)
    expect(stats.today).toEqual({ count: 1, total: 5_000 })
  })

  it("compte un vrai paiement fait avec le service de paiement", async () => {
    const merchant = await createValidatedMerchant()
    const payer = await createUser("Kofi")
    await setBalance(payer.uid, 10_000)
    await new PayService().call({
      uid: payer.uid,
      merchantCode: merchant.merchantCode,
      amount: 2_500,
      pin: payer.pin,
      idempotencyKey: "stats-real-payment-0001",
    })

    const stats = await new MerchantStatsService().call(merchant.uid)
    expect(stats).toEqual({
      today: { count: 1, total: 2_500 },
      week: { count: 1, total: 2_500 },
      month: { count: 1, total: 2_500 },
    })
  })

  it("renvoie zéro à un utilisateur qui n'est pas marchand", async () => {
    const user = await createUser()
    const stats = await new MerchantStatsService().call(user.uid, NOW)
    expect(stats.month).toEqual({ count: 0, total: 0 })
  })
})

describe("stats admin", () => {
  beforeEach(clearFirestore)

  it("renvoie des zéros sur une base vide", async () => {
    const zero = { count: 0, total: 0 }
    expect(await new AdminStatsService().call(NOW)).toEqual({
      today: zero,
      week: zero,
      month: zero,
      all: zero,
      activeMerchants: 0,
      validatedMerchants: 0,
      pendingMerchants: 0,
    })
  })

  it("compte les paiements QR réussis par période, sans les recharges ni les refus", async () => {
    const merchant = await createValidatedMerchant()
    const uid = merchant.uid
    await seed({ merchantUid: uid, amount: 1_000, at: "2026-12-16T09:00:00Z" })
    await seed({ merchantUid: uid, amount: 2_000, at: "2026-12-15T09:00:00Z" })
    await seed({ merchantUid: uid, amount: 4_000, at: "2026-12-02T09:00:00Z" })
    await seed({ merchantUid: uid, amount: 8_000, at: "2026-10-02T09:00:00Z" })
    await seed({ merchantUid: uid, amount: 99_000, at: "2026-12-16T09:00:00Z", status: "refused" })
    await seed({ merchantUid: uid, amount: 99_000, at: "2026-12-16T09:00:00Z", type: "topup" })

    const stats = await new AdminStatsService().call(NOW)
    expect(stats.today).toEqual({ count: 1, total: 1_000 })
    expect(stats.week).toEqual({ count: 2, total: 3_000 })
    expect(stats.month).toEqual({ count: 3, total: 7_000 })
    expect(stats.all).toEqual({ count: 4, total: 15_000 })
  })

  it("ne compte pas une vraie recharge", async () => {
    const user = await createUser()
    await new TopUpService().call({
      adminUid: "admin-1",
      userUid: user.uid,
      amount: 50_000,
      idempotencyKey: "stats-topup-key-0000001",
    })
    expect((await new AdminStatsService().call()).all).toEqual({ count: 0, total: 0 })
  })

  it("distingue marchands actifs, validés et en attente", async () => {
    const active = await createValidatedMerchant("Active")
    const idle = await createValidatedMerchant("Inactive")
    const old = await createValidatedMerchant("Ancienne vente")
    const payer = await createUser("Kofi")
    await setBalance(payer.uid, 50_000)
    await db
      .doc(`merchants/${old.uid}`)
      .update({ lastSaleAt: Timestamp.fromDate(new Date("2026-11-10T00:00:00Z")) })
    await db.doc(`merchants/${idle.uid}`).update({ lastSaleAt: null })

    await new PayService().call({
      uid: payer.uid,
      merchantCode: active.merchantCode,
      amount: 1_000,
      pin: payer.pin,
      idempotencyKey: "stats-active-merchant-01",
    })
    await createPendingMerchant("En attente")

    const stats = await new AdminStatsService().call()
    expect(stats).toMatchObject({
      activeMerchants: 1,
      validatedMerchants: 3,
      pendingMerchants: 1,
    })
    expect((await readDoc<MerchantDoc>(`merchants/${active.uid}`))?.lastSaleAt).not.toBeNull()
  })

  it("compte comme actif un marchand dont la dernière vente date de 29 jours, pas de 31", async () => {
    const recent = await createValidatedMerchant("Récent")
    const stale = await createValidatedMerchant("Ancien")
    await db
      .doc(`merchants/${recent.uid}`)
      .update({ lastSaleAt: Timestamp.fromDate(new Date("2026-11-17T15:00:00Z")) })
    await db
      .doc(`merchants/${stale.uid}`)
      .update({ lastSaleAt: Timestamp.fromDate(new Date("2026-11-15T15:00:00Z")) })

    expect((await new AdminStatsService().call(NOW)).activeMerchants).toBe(1)
  })

  it("ne compte pas comme actif un marchand suspendu", async () => {
    const merchant = await createValidatedMerchant()
    await db.doc(`merchants/${merchant.uid}`).update({
      status: "suspended",
      lastSaleAt: Timestamp.fromDate(NOW),
    })
    expect((await new AdminStatsService().call(NOW)).activeMerchants).toBe(0)
  })
})
