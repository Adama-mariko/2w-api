import { AppException } from "../app_exception"

export class InvalidInputException extends AppException {
  constructor(fields: Record<string, string>) {
    super("invalid-argument", "invalid_input", "Les informations envoyées sont invalides.", {
      fields,
    })
  }
}
