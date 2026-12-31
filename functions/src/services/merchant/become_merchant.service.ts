import { FieldValue } from "firebase-admin/firestore"
import { AccountBlockedException } from "../../exceptions/auth/account_blocked.exception"
import { InvalidCredentialsException } from "../../exceptions/auth/invalid_credentials.exception"
import { MerchantAlreadyExistsException } from "../../exceptions/merchant/merchant_already_exists.exception"
import { MerchantFilesMissingException } from "../../exceptions/merchant/merchant_files_missing.exception"
import { db, storage } from "../../firebase"
import { Collections } from "../../models/collections"
import { merchantFilePaths, MerchantStatus, type MerchantDoc } from "../../models/merchant"
import type { UserDoc } from "../../models/user"

export type BecomeMerchantParams = { uid: string; shopName: string; location: string }

/**
 * Enregistre la demande marchand. Les trois photos sont envoyées par l'application dans Storage,
 * à un chemin fixe ; on vérifie ici qu'elles existent avant d'accepter la demande.
 * Une demande refusée peut être renvoyée.
 */
export default class BecomeMerchantService {
  async call(params: BecomeMerchantParams): Promise<{ status: MerchantStatus }> {
    const merchantRef = db.collection(Collections.merchants).doc(params.uid)
    const [userSnap, merchantSnap] = await Promise.all([
      db.collection(Collections.users).doc(params.uid).get(),
      merchantRef.get(),
    ])

    if (!userSnap.exists) throw new InvalidCredentialsException()
    if ((userSnap.data() as UserDoc).blocked) throw new AccountBlockedException()

    if (merchantSnap.exists) {
      const status = (merchantSnap.data() as MerchantDoc).status
      if (status !== MerchantStatus.rejected) throw new MerchantAlreadyExistsException(status)
    }

    const files = merchantFilePaths(params.uid)
    await this.assertFilesExist([files.idFrontPath, files.idBackPath, files.photoPath])

    const merchant: Omit<MerchantDoc, "createdAt"> & { createdAt: FieldValue } = {
      uid: params.uid,
      shopName: params.shopName,
      location: params.location,
      status: MerchantStatus.pending,
      merchantCode: null,
      rejectionReason: null,
      idFrontPath: files.idFrontPath,
      idBackPath: files.idBackPath,
      photoPath: files.photoPath,
      createdAt: FieldValue.serverTimestamp(),
      reviewedAt: null,
      lastSaleAt: null,
      reviewedBy: null,
    }
    await merchantRef.set(merchant)
    return { status: MerchantStatus.pending }
  }

  private async assertFilesExist(paths: string[]): Promise<void> {
    const bucket = storage.bucket()
    const results = await Promise.all(
      paths.map(async (path) => (await bucket.file(path).exists())[0]),
    )
    const missing = paths.filter((_, index) => !results[index])
    if (missing.length > 0) throw new MerchantFilesMissingException(missing)
  }
}
