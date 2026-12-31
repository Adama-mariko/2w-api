/** Fuseau Africa/Lome = UTC+0 toute l'année : les dates UTC sont les dates locales. */

/** Clé du mois calendaire, par exemple "2026-12". */
export function monthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`
}

export function startOfDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
}

/** Début de semaine, le lundi à 00:00. */
export function startOfWeek(date: Date): Date {
  const day = startOfDay(date)
  const sinceMonday = (day.getUTCDay() + 6) % 7
  return new Date(day.getTime() - sinceMonday * 86_400_000)
}

export function startOfMonth(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1))
}
