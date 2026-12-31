import type { Timestamp } from "firebase-admin/firestore"

/** Document public de l'utilisateur, lisible par lui-même. Aucun secret ici. */
export interface UserDoc {
  name: string
  phone: string
  userCode: string
  balance: number
  blocked: boolean
  mustChangePin: boolean
  photoPath: string | null
  createdAt: Timestamp
}

/** Secrets de l'utilisateur, jamais lisibles par un client. */
export interface SecretDoc {
  pinHash: string
  pinAttempts: number
  lockedUntil: Timestamp | null
}

export function avatarPath(uid: string): string {
  return `users/${uid}/avatar.jpg`
}
