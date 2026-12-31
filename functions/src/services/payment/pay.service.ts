import { Timestamp } from "firebase-admin/firestore"
import { DEFAULT_LIMITS } from "../../config"
import { IdempotencyKeyReusedException } from "../../exceptions/common/idempotency_key_reused.exception"
import { AccountBlockedException } from "../../exceptions/auth/account_blocked.exception"
import { AccountLockedException } from "../../exceptions/auth/account_locked.exception"
import { PinChangeRequiredException } from "../../exceptions/auth/pin_change_required.exception"
import { PinIncorrectException } from "../../exceptions/auth/pin_incorrect.exception"
import type { AppException } from "../../exceptions/app_exception"
import { MerchantNotFoundException } from "../../exceptions/merchant/merchant_not_found.exception"
import { AmountTooHighException } from "../../exceptions/payment/amount_too_high.exception"
import { InsufficientFundsException } from "../../exceptions/payment/insufficient_funds.exception"
import { MonthlyCapReachedException } from "../../exceptions/payment/monthly_cap_reached.exception"
import { SelfPaymentException } from "../../exceptions/payment/self_payment.exception"
import { db } from "../../firebase"
import { Collections } from "../../models/collections"
import type { LimitsDoc } from "../../models/limits"
import { MerchantStatus, type MerchantDoc } from "../../models/merchant"
import type { MonthlySpendDoc, RefusalReason, TransactionDoc } from "../../models/transaction"
import type { UserDoc } from "../../models/user"
import { monthKey } from "../../utils/time"
import PinGuardService from "../auth/pin_guard.service"
import { buildRefusal, newReference } from "./refusal"

export type PayParams = {
  uid: string
  merchantCode: string
  amount: number
  pin: string
  idempotencyKey: string
}

export type PayResult = {
  transactionId: string
  reference: string
  amount: number
  payerName: string
  merchantName: string
  merchantCode: string
  newBalance: number
  createdAt: number
  /** Vrai quand la même demande a déjà été traitée : rien n'a été débité une seconde fois. */
  replayed: boolean
}

type Outcome = { kind: "paid"; result: PayResult } | { kind: "refused"; error: AppException }

/**
 * Paiement d'un client à un marchand.
 *
 * 1. Le PIN est vérifié (essais comptés, blocage de 15 minutes).
 * 2. Le débit, le crédit, le cumul du mois et la trace du paiement sont écrits dans UNE seule
 *    transaction Firestore : tout réussit ou rien ne bouge.
 * 3. Un paiement refusé est consigné (raison, montant) pour l'administration, puis l'erreur
 *    est renvoyée à l'application.
 *
 * La clé d'idempotence est l'identifiant de la transaction : rejouer la même demande renvoie le
 * même reçu sans débiter deux fois.
 */
export default class PayService {
  constructor(private readonly pinGuard = new PinGuardService()) {}

  async call(params: PayParams): Promise<PayResult> {
    const payer = await this.verifyPayer(params)

    const outcome = await db.runTransaction<Outcome>(async (tx) => {
      const refuse = (
        reason: RefusalReason,
        error: AppException,
        merchant?: { uid: string; name: string },
      ): Outcome => {
        tx.set(
          db.collection(Collections.transactions).doc(),
          buildRefusal({
            amount: params.amount,
            merchantCode: params.merchantCode,
            reason,
            payer: { uid: params.uid, name: payer.name, phone: payer.phone },
            merchant,
          }),
        )
        return { kind: "refused", error }
      }

      const transactionRef = db
        .collection(Collections.transactions)
        .doc(`${params.uid}_${params.idempotencyKey}`)
      const payerRef = db.collection(Collections.users).doc(params.uid)
      const month = monthKey(new Date())
      const spendRef = db.collection(Collections.monthlySpend).doc(`${params.uid}_${month}`)

      // Toutes les lectures d'abord : Firestore refuse une lecture après une écriture.
      const [existing, payerSnap, spendSnap, limitsSnap, codeSnap] = await Promise.all([
        tx.get(transactionRef),
        tx.get(payerRef),
        tx.get(spendRef),
        tx.get(db.collection(Collections.config).doc("limits")),
        tx.get(db.collection(Collections.merchantCodes).doc(params.merchantCode)),
      ])

      if (existing.exists) {
        const done = existing.data() as TransactionDoc
        // Même clé pour un autre montant ou un autre marchand : ce n'est pas un rejeu.
        if (done.amount !== params.amount || done.merchantCode !== params.merchantCode) {
          throw new IdempotencyKeyReusedException()
        }
        return {
          kind: "paid",
          result: toResult(existing.id, done, true),
        }
      }

      const current = payerSnap.data() as UserDoc
      if (current.blocked) return refuse("account_blocked", new AccountBlockedException())

      const merchantUid = (codeSnap.data() as { uid?: string } | undefined)?.uid
      const [merchantSnap, merchantUserSnap] = merchantUid
        ? await Promise.all([
            tx.get(db.collection(Collections.merchants).doc(merchantUid)),
            tx.get(db.collection(Collections.users).doc(merchantUid)),
          ])
        : [undefined, undefined]
      const merchant = merchantSnap?.data() as MerchantDoc | undefined
      const merchantUser = merchantUserSnap?.data() as UserDoc | undefined

      if (
        !merchantUid ||
        !merchant ||
        !merchantUser ||
        merchant.status !== MerchantStatus.validated ||
        merchantUser.blocked
      ) {
        return refuse("merchant_not_found", new MerchantNotFoundException(params.merchantCode))
      }
      const merchantInfo = { uid: merchantUid, name: merchant.shopName }

      if (merchantUid === params.uid) {
        return refuse("self_payment", new SelfPaymentException(), merchantInfo)
      }

      const limits = (limitsSnap.data() as LimitsDoc | undefined) ?? DEFAULT_LIMITS
      if (params.amount > limits.maxPerPayment) {
        return refuse(
          "amount_too_high",
          new AmountTooHighException(params.amount, limits.maxPerPayment),
          merchantInfo,
        )
      }
      if (current.balance < params.amount) {
        return refuse(
          "insufficient_funds",
          new InsufficientFundsException(params.amount, current.balance),
          merchantInfo,
        )
      }
      const paidThisMonth = (spendSnap.data() as MonthlySpendDoc | undefined)?.total ?? 0
      if (paidThisMonth + params.amount > limits.maxPerMonth) {
        return refuse(
          "monthly_cap_reached",
          new MonthlyCapReachedException(paidThisMonth, limits.maxPerMonth),
          merchantInfo,
        )
      }

      const payerBalanceAfter = current.balance - params.amount
      const merchantBalanceAfter = merchantUser.balance + params.amount
      const transaction: TransactionDoc = {
        type: "qr_payment",
        status: "success",
        reason: null,
        amount: params.amount,
        fee: 0,
        reference: newReference(),
        payerUid: params.uid,
        payerName: current.name,
        payerPhone: current.phone,
        merchantUid,
        merchantName: merchant.shopName,
        merchantCode: params.merchantCode,
        payerBalanceAfter,
        merchantBalanceAfter,
        recipientUid: null,
        recipientBalanceAfter: null,
        adminUid: null,
        participants: [params.uid, merchantUid],
        idempotencyKey: params.idempotencyKey,
        notified: false,
        createdAt: Timestamp.now(),
      }

      tx.update(payerRef, { balance: payerBalanceAfter })
      tx.update(db.collection(Collections.users).doc(merchantUid), {
        balance: merchantBalanceAfter,
      })
      tx.update(db.collection(Collections.merchants).doc(merchantUid), {
        lastSaleAt: transaction.createdAt,
      })
      tx.set(spendRef, {
        uid: params.uid,
        month,
        total: paidThisMonth + params.amount,
      } satisfies MonthlySpendDoc)
      tx.set(transactionRef, transaction)

      return { kind: "paid", result: toResult(transactionRef.id, transaction, false) }
    })

    if (outcome.kind === "refused") throw outcome.error
    return outcome.result
  }

  /** Vérifie le PIN. Un échec est consigné avant d'être renvoyé. */
  private async verifyPayer(params: PayParams): Promise<UserDoc> {
    let payer: UserDoc
    try {
      payer = await this.pinGuard.call(params.uid, params.pin)
    } catch (error) {
      const reason = pinFailureReason(error)
      if (reason) await this.logRefusal(params, reason)
      throw error
    }

    if (payer.mustChangePin) {
      await this.logRefusal(params, "pin_change_required")
      throw new PinChangeRequiredException()
    }
    return payer
  }

  private async logRefusal(params: PayParams, reason: RefusalReason): Promise<void> {
    const snapshot = await db.collection(Collections.users).doc(params.uid).get()
    const user = snapshot.data() as UserDoc | undefined
    await db.collection(Collections.transactions).add(
      buildRefusal({
        amount: params.amount,
        merchantCode: params.merchantCode,
        reason,
        payer: user ? { uid: params.uid, name: user.name, phone: user.phone } : null,
      }),
    )
  }
}

function pinFailureReason(error: unknown): RefusalReason | null {
  if (error instanceof PinIncorrectException) return "wrong_pin"
  if (error instanceof AccountLockedException) return "account_locked"
  if (error instanceof AccountBlockedException) return "account_blocked"
  return null
}

function toResult(id: string, transaction: TransactionDoc, replayed: boolean): PayResult {
  return {
    transactionId: id,
    reference: transaction.reference,
    amount: transaction.amount,
    payerName: transaction.payerName ?? "",
    merchantName: transaction.merchantName ?? "",
    merchantCode: transaction.merchantCode ?? "",
    newBalance: transaction.payerBalanceAfter ?? 0,
    createdAt: transaction.createdAt.toMillis(),
    replayed,
  }
}
