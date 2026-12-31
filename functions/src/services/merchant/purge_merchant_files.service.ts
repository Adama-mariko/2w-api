import { storage } from "../../firebase"
import { merchantFilePaths } from "../../models/merchant"

/** Supprime la CNI et les photos d'un marchand supprimé (données personnelles). */
export default class PurgeMerchantFilesService {
  async call(uid: string): Promise<void> {
    await storage.bucket().deleteFiles({ prefix: `${merchantFilePaths(uid).folder}/`, force: true })
  }
}
