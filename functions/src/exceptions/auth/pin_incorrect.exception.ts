import { AppException } from "../app_exception"

export class PinIncorrectException extends AppException {
  constructor(attemptsLeft: number) {
    super("failed-precondition", "pin_incorrect", "Le code saisi n'est pas le bon.", {
      attemptsLeft,
    })
  }
}
