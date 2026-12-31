import { ExpenseNotFoundException } from "../../exceptions/expense/expense_not_found.exception"
import { db } from "../../firebase"
import { Collections } from "../../models/collections"
import type { ExpenseDoc } from "../../models/expense"

/** Supprime une dépense. Celle d'un autre utilisateur est traitée comme inexistante. */
export default class DeleteExpenseService {
  async call(uid: string, expenseId: string): Promise<void> {
    await db.runTransaction(async (tx) => {
      const ref = db.collection(Collections.expenses).doc(expenseId)
      const snapshot = await tx.get(ref)
      const expense = snapshot.data() as ExpenseDoc | undefined
      if (!expense || expense.uid !== uid) throw new ExpenseNotFoundException()
      tx.delete(ref)
    })
  }
}
