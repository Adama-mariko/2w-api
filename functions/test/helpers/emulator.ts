import { db } from "../../src/firebase"

const PROJECT = process.env.GCLOUD_PROJECT ?? "demo-2w"

/** Vide tout Firestore entre deux tests (API REST de l'émulateur). */
export async function clearFirestore(): Promise<void> {
  const host = process.env.FIRESTORE_EMULATOR_HOST
  if (!host) throw new Error("Lancez les tests avec `npm test` : l'émulateur Firestore est requis.")
  const response = await fetch(
    `http://${host}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`,
    { method: "DELETE" },
  )
  if (!response.ok) throw new Error(`Impossible de vider Firestore : ${response.status}`)
}

export async function readDoc<T>(path: string): Promise<T | undefined> {
  const snapshot = await db.doc(path).get()
  return snapshot.data() as T | undefined
}

/** Capture l'exception levée par une promesse (ou null si elle réussit). */
export async function catchError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise
    return null
  } catch (error) {
    return error
  }
}
