import { DEFAULT_LIMITS } from "../../config"
import { db } from "../../firebase"
import { Collections } from "../../models/collections"
import type { LimitsDoc } from "../../models/limits"

/**
 * Plafonds appliqués à tous les testeurs : ceux de `config/limits` s'il existe, sinon les valeurs
 * par défaut de la V1 (comme dans `pay`). Lecture seule : l'écran « Plafonds » de l'admin les affiche.
 */
export default class GetLimitsService {
  async call(): Promise<LimitsDoc> {
    const snap = await db.collection(Collections.config).doc("limits").get()
    const data = snap.data() as Partial<LimitsDoc> | undefined
    return {
      maxPerPayment: data?.maxPerPayment ?? DEFAULT_LIMITS.maxPerPayment,
      maxPerMonth: data?.maxPerMonth ?? DEFAULT_LIMITS.maxPerMonth,
    }
  }
}
