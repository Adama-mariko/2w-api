import type { Timestamp } from "firebase-admin/firestore"

export const MerchantStatus = {
  pending: "pending",
  validated: "validated",
  rejected: "rejected",
  suspended: "suspended",
} as const
export type MerchantStatus = (typeof MerchantStatus)[keyof typeof MerchantStatus]

/** Un marchand = une demande par utilisateur. L'identifiant du document est l'uid. */
export interface MerchantDoc {
  uid: string
  shopName: string
  location: string
  status: MerchantStatus
  merchantCode: string | null
  rejectionReason: string | null
  idFrontPath: string
  idBackPath: string
  photoPath: string
  createdAt: Timestamp
  reviewedAt: Timestamp | null
  reviewedBy: string | null
  /** Dernier paiement reçu : sert à compter les marchands actifs (30 derniers jours). */
  lastSaleAt: Timestamp | null
}

export function merchantFilePaths(uid: string) {
  const folder = `merchants/${uid}`
  return {
    folder,
    idFrontPath: `${folder}/id_front.jpg`,
    idBackPath: `${folder}/id_back.jpg`,
    photoPath: `${folder}/photo.jpg`,
  }
}
