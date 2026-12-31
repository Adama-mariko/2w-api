import type { Transaction } from "firebase-admin/firestore"
import { db } from "../../firebase"
import { Collections } from "../../models/collections"

/**
 * Réserve le numéro suivant d'un compteur (utilisateurs, marchands) sans doublon possible.
 * Firestore exige toutes les lectures avant les écritures : appelez cette fonction après vos
 * propres lectures, et avant vos écritures.
 */
export async function takeSequence(tx: Transaction, name: string): Promise<number> {
  const ref = db.collection(Collections.counters).doc(name)
  const snapshot = await tx.get(ref)
  const last = (snapshot.data() as { last?: number } | undefined)?.last ?? 0
  tx.set(ref, { last: last + 1 })
  return last + 1
}
