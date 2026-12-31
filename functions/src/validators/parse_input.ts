import type { z } from "zod"
import { InvalidInputException } from "../exceptions/common/invalid_input.exception"

/** Valide les données d'un appel, ou lève une InvalidInputException qui liste les champs fautifs. */
export function parseInput<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data)
  if (result.success) return result.data

  const fields: Record<string, string> = {}
  for (const issue of result.error.issues) {
    const key = issue.path.join(".") || "_"
    fields[key] ??= issue.message
  }
  throw new InvalidInputException(fields)
}
