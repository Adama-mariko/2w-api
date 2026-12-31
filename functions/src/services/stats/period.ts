import { startOfDay, startOfMonth, startOfWeek } from "../../utils/time"

export type Periods = { today: Date; week: Date; month: Date }

/** Débuts de la journée, de la semaine (lundi) et du mois, en heure de Lomé (UTC+0). */
export function periodStarts(now: Date = new Date()): Periods {
  return { today: startOfDay(now), week: startOfWeek(now), month: startOfMonth(now) }
}
