import { AggregateField, Timestamp } from "firebase-admin/firestore"
import { ExpenseLimitReachedException } from "../../exceptions/expense/expense_limit_reached.exception"
import { db } from "../../firebase"
import { Collections } from "../../models/collections"
import { MAX_EXPENSES_PER_USER, type ExpenseDoc } from "../../models/expense"

export type AddExpenseParams = { uid: string; label: string; amount: number; spentOn?: Date }

/** Note une dépense. Le solde 2W n'est pas touché : c'est un carnet, pas un paiement. */
export default class AddExpenseService {
  async call(params: AddExpenseParams): Promise<{ expenseId: string }> {
    const expenses = db.collection(Collections.expenses)
    const owned = expenses.where("uid", "==", params.uid)
    const { count } = (await owned.aggregate({ count: AggregateField.count() }).get()).data()
    if (count >= MAX_EXPENSES_PER_USER)
      throw new ExpenseLimitReachedException(MAX_EXPENSES_PER_USER)

    const now = Timestamp.now()
    const expense: ExpenseDoc = {
      uid: params.uid,
      label: params.label,
      amount: params.amount,
      spentAt: params.spentOn ? Timestamp.fromDate(params.spentOn) : now,
      createdAt: now,
    }
    const ref = await expenses.add(expense)
    return { expenseId: ref.id }
  }
}
