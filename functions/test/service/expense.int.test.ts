import { Timestamp } from "firebase-admin/firestore"
import { beforeEach, describe, expect, it } from "vitest"
import { ExpenseLimitReachedException } from "../../src/exceptions/expense/expense_limit_reached.exception"
import { ExpenseNotFoundException } from "../../src/exceptions/expense/expense_not_found.exception"
import { db } from "../../src/firebase"
import { MAX_EXPENSES_PER_USER, type ExpenseDoc } from "../../src/models/expense"
import AddExpenseService from "../../src/services/expense/add_expense.service"
import DeleteExpenseService from "../../src/services/expense/delete_expense.service"
import BudgetService from "../../src/services/stats/budget.service"
import PayService from "../../src/services/payment/pay.service"
import { catchError, clearFirestore, readDoc } from "../helpers/emulator"
import { createUser, createValidatedMerchant, getBalance, setBalance } from "../helpers/factories"

// Mercredi 16 décembre 2026, 15 h. Lundi = le 14, début du mois = le 1er.
const NOW = new Date("2026-12-16T15:00:00Z")

async function addExpense(uid: string, amount: number, at: string, label = "Transport") {
  const expense: ExpenseDoc = {
    uid,
    label,
    amount,
    spentAt: Timestamp.fromDate(new Date(at)),
    createdAt: Timestamp.now(),
  }
  await db.collection("expenses").add(expense)
}

async function addSale(merchantUid: string, amount: number, at: string) {
  await db.collection("transactions").add({
    type: "qr_payment",
    status: "success",
    amount,
    merchantUid,
    createdAt: Timestamp.fromDate(new Date(at)),
  })
}

describe("AddExpenseService", () => {
  beforeEach(clearFirestore)

  it("note la dépense sans toucher au solde", async () => {
    const user = await createUser()
    await setBalance(user.uid, 10_000)

    const { expenseId } = await new AddExpenseService().call({
      uid: user.uid,
      label: "Achat de marchandise",
      amount: 20_000,
    })

    expect(await readDoc<ExpenseDoc>(`expenses/${expenseId}`)).toMatchObject({
      uid: user.uid,
      label: "Achat de marchandise",
      amount: 20_000,
    })
    expect(await getBalance(user.uid)).toBe(10_000)
    expect((await db.collection("transactions").get()).size).toBe(0)
  })

  it("date la dépense à maintenant par défaut, ou au jour choisi", async () => {
    const user = await createUser()
    const service = new AddExpenseService()
    const now = await service.call({ uid: user.uid, label: "Taxi", amount: 500 })
    const past = await service.call({
      uid: user.uid,
      label: "Loyer",
      amount: 500,
      spentOn: new Date("2026-12-10T12:00:00Z"),
    })

    const nowDoc = await readDoc<ExpenseDoc>(`expenses/${now.expenseId}`)
    const pastDoc = await readDoc<ExpenseDoc>(`expenses/${past.expenseId}`)
    expect(Math.abs((nowDoc?.spentAt.toMillis() ?? 0) - Date.now())).toBeLessThan(60_000)
    expect(pastDoc?.spentAt.toDate().toISOString()).toBe("2026-12-10T12:00:00.000Z")
  })

  it("refuse au-delà de la limite par utilisateur, sans bloquer les autres", async () => {
    const user = await createUser("A")
    const other = await createUser("B")
    for (let start = 0; start < MAX_EXPENSES_PER_USER; start += 500) {
      const batch = db.batch()
      for (let i = 0; i < 500; i += 1) {
        batch.set(db.collection("expenses").doc(), {
          uid: user.uid,
          label: "x",
          amount: 1,
          spentAt: Timestamp.now(),
          createdAt: Timestamp.now(),
        })
      }
      await batch.commit()
    }

    const error = await catchError(
      new AddExpenseService().call({ uid: user.uid, label: "Une de trop", amount: 100 }),
    )
    expect(error).toBeInstanceOf(ExpenseLimitReachedException)
    await expect(
      new AddExpenseService().call({ uid: other.uid, label: "Taxi", amount: 100 }),
    ).resolves.toHaveProperty("expenseId")
  })
})

describe("DeleteExpenseService", () => {
  beforeEach(clearFirestore)

  it("supprime sa dépense", async () => {
    const user = await createUser()
    const { expenseId } = await new AddExpenseService().call({
      uid: user.uid,
      label: "Taxi",
      amount: 500,
    })
    await new DeleteExpenseService().call(user.uid, expenseId)
    expect(await readDoc(`expenses/${expenseId}`)).toBeUndefined()
  })

  it("refuse la dépense d'un autre, comme si elle n'existait pas", async () => {
    const [owner, intruder] = [await createUser("A"), await createUser("B")]
    const { expenseId } = await new AddExpenseService().call({
      uid: owner.uid,
      label: "Taxi",
      amount: 500,
    })

    const error = await catchError(new DeleteExpenseService().call(intruder.uid, expenseId))
    expect(error).toBeInstanceOf(ExpenseNotFoundException)
    expect(await readDoc(`expenses/${expenseId}`)).toBeDefined()
  })

  it("refuse une dépense inconnue ou déjà supprimée", async () => {
    const user = await createUser()
    expect(await catchError(new DeleteExpenseService().call(user.uid, "inconnue"))).toBeInstanceOf(
      ExpenseNotFoundException,
    )
  })
})

describe("BudgetService", () => {
  beforeEach(clearFirestore)

  it("renvoie des zéros pour un utilisateur sans rien", async () => {
    const user = await createUser()
    const zero = { count: 0, total: 0 }
    const period = { income: zero, expenses: zero, remaining: 0 }
    expect(await new BudgetService().call(user.uid, NOW)).toEqual({
      today: period,
      week: period,
      month: period,
    })
  })

  it("calcule entrées, dépenses et reste par période", async () => {
    const merchant = await createValidatedMerchant()
    const uid = merchant.uid
    await addSale(uid, 40_000, "2026-12-16T09:00:00Z")
    await addSale(uid, 7_500, "2026-12-15T09:00:00Z")
    await addSale(uid, 10_000, "2026-12-02T09:00:00Z")
    await addExpense(uid, 20_000, "2026-12-16T08:00:00Z", "Achat de marchandise")
    await addExpense(uid, 3_000, "2026-12-16T10:00:00Z")
    await addExpense(uid, 5_000, "2026-12-14T10:00:00Z")
    await addExpense(uid, 1_000, "2026-12-13T23:59:59Z") // dimanche : hors semaine
    await addExpense(uid, 9_000, "2026-11-30T10:00:00Z") // mois précédent

    const budget = await new BudgetService().call(uid, NOW)

    expect(budget.today).toEqual({
      income: { count: 1, total: 40_000 },
      expenses: { count: 2, total: 23_000 },
      remaining: 17_000,
    })
    expect(budget.week).toEqual({
      income: { count: 2, total: 47_500 },
      expenses: { count: 3, total: 28_000 },
      remaining: 19_500,
    })
    expect(budget.month).toEqual({
      income: { count: 3, total: 57_500 },
      expenses: { count: 4, total: 29_000 },
      remaining: 28_500,
    })
  })

  it("laisse le reste devenir négatif quand les dépenses dépassent les entrées", async () => {
    const merchant = await createValidatedMerchant()
    await addSale(merchant.uid, 1_000, "2026-12-16T09:00:00Z")
    await addExpense(merchant.uid, 4_000, "2026-12-16T09:00:00Z")
    expect((await new BudgetService().call(merchant.uid, NOW)).today.remaining).toBe(-3_000)
  })

  it("compte les dépenses d'un client qui n'est pas marchand, avec zéro entrée", async () => {
    const user = await createUser()
    await addExpense(user.uid, 2_500, "2026-12-16T09:00:00Z")
    const budget = await new BudgetService().call(user.uid, NOW)
    expect(budget.today).toEqual({
      income: { count: 0, total: 0 },
      expenses: { count: 1, total: 2_500 },
      remaining: -2_500,
    })
  })

  it("ignore les dépenses des autres utilisateurs", async () => {
    const [a, b] = [await createUser("A"), await createUser("B")]
    await addExpense(a.uid, 2_500, "2026-12-16T09:00:00Z")
    await addExpense(b.uid, 9_999, "2026-12-16T09:00:00Z")
    expect((await new BudgetService().call(a.uid, NOW)).month.expenses.total).toBe(2_500)
  })

  it("ne compte comme entrée ni un paiement fait ni un paiement refusé", async () => {
    const merchant = await createValidatedMerchant()
    const payer = await createUser("Kofi")
    await setBalance(payer.uid, 10_000)
    await new PayService().call({
      uid: payer.uid,
      merchantCode: merchant.merchantCode,
      amount: 2_000,
      pin: payer.pin,
      idempotencyKey: "budget-payment-key-001",
    })
    await new PayService()
      .call({
        uid: payer.uid,
        merchantCode: merchant.merchantCode,
        amount: 99_999,
        pin: payer.pin,
        idempotencyKey: "budget-refused-key-001",
      })
      .catch(() => undefined)

    const merchantBudget = await new BudgetService().call(merchant.uid)
    const payerBudget = await new BudgetService().call(payer.uid)
    expect(merchantBudget.today.income).toEqual({ count: 1, total: 2_000 })
    expect(payerBudget.today.income).toEqual({ count: 0, total: 0 })
  })

  it("reflète une dépense ajoutée puis supprimée", async () => {
    const user = await createUser()
    const { expenseId } = await new AddExpenseService().call({
      uid: user.uid,
      label: "Taxi",
      amount: 700,
    })
    expect((await new BudgetService().call(user.uid)).today.expenses.total).toBe(700)
    await new DeleteExpenseService().call(user.uid, expenseId)
    expect((await new BudgetService().call(user.uid)).today.expenses.total).toBe(0)
  })
})
