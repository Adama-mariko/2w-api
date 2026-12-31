import { onCall } from "firebase-functions/v2/https"
import AddExpenseService from "../../services/expense/add_expense.service"
import DeleteExpenseService from "../../services/expense/delete_expense.service"
import BudgetService from "../../services/stats/budget.service"
import { addExpenseSchema, deleteExpenseSchema } from "../../validators/expense.validator"
import { parseInput } from "../../validators/parse_input"
import { requireAuth } from "../common/require_auth"
import { run } from "../common/run"

export const addExpense = onCall((request) =>
  run(() => {
    const uid = requireAuth(request)
    return new AddExpenseService().call({ uid, ...parseInput(addExpenseSchema, request.data) })
  }),
)

export const deleteExpense = onCall((request) =>
  run(async () => {
    const uid = requireAuth(request)
    const { expenseId } = parseInput(deleteExpenseSchema, request.data)
    await new DeleteExpenseService().call(uid, expenseId)
    return { ok: true }
  }),
)

export const budget = onCall((request) => run(() => new BudgetService().call(requireAuth(request))))
