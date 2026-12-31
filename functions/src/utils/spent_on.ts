const DAY_MS = 86_400_000

/**
 * Lit un jour "AAAA-MM-JJ" et renvoie ce jour à midi (heure de Lomé, UTC+0).
 * Refuse une date qui n'existe pas, une date future ou une date de plus d'un an.
 */
export function parseSpentOn(value: string, now: Date = new Date()): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null

  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(Date.UTC(year, month - 1, day, 12))
  const exists =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  if (!exists) return null

  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const dayStart = Date.UTC(year, month - 1, day)
  if (dayStart > today) return null
  if (today - dayStart > 365 * DAY_MS) return null
  return date
}
