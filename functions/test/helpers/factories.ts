import { db, storage } from "../../src/firebase"
import { merchantFilePaths } from "../../src/models/merchant"
import RegisterService from "../../src/services/auth/register.service"
import ApproveMerchantService from "../../src/services/merchant/approve_merchant.service"
import BecomeMerchantService from "../../src/services/merchant/become_merchant.service"

let counter = 0

/** Crée un utilisateur avec un numéro unique. */
export async function createUser(name = "Kofi Mensah", pin = "1234") {
  counter += 1
  const phone = `+2289${String(1_000_000 + counter)}`
  const result = await new RegisterService().call({ name, phone, pin })
  return { ...result, phone, pin, name }
}

export async function uploadMerchantFiles(uid: string, only?: string[]): Promise<void> {
  const files = merchantFilePaths(uid)
  const paths = [files.idFrontPath, files.idBackPath, files.photoPath].filter(
    (path) => !only || only.some((name) => path.endsWith(name)),
  )
  await Promise.all(
    paths.map((path) =>
      storage.bucket().file(path).save(Buffer.from("jpeg"), { contentType: "image/jpeg" }),
    ),
  )
}

/** Crée un utilisateur qui a envoyé sa demande marchand (en attente de validation). */
export async function createPendingMerchant(
  shopName = "Boutique Ama",
  location = "Grand Marché, Lomé",
) {
  const user = await createUser(shopName)
  await uploadMerchantFiles(user.uid)
  await new BecomeMerchantService().call({ uid: user.uid, shopName, location })
  return user
}

/** Crée un marchand validé par l'administration, avec son ID 2W-WW###. */
export async function createValidatedMerchant(shopName = "Boutique Ama") {
  const user = await createPendingMerchant(shopName)
  const { merchantCode } = await new ApproveMerchantService().call({
    merchantUid: user.uid,
    adminUid: "admin-1",
  })
  return { ...user, merchantCode }
}

export async function setBalance(uid: string, balance: number): Promise<void> {
  await db.doc(`users/${uid}`).update({ balance })
}

export async function getBalance(uid: string): Promise<number> {
  return ((await db.doc(`users/${uid}`).get()).data() as { balance: number }).balance
}
