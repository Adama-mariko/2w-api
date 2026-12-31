import { AppException } from "../app_exception"

export class ExpenseNotFoundException extends AppException {
  constructor() {
    super("not-found", "expense_not_found", "Cette dépense n'existe pas.")
  }
}
