import { ProfilePhotoMissingException } from "../../exceptions/user/profile_photo_missing.exception"
import { UserNotFoundException } from "../../exceptions/user/user_not_found.exception"
import { db, storage } from "../../firebase"
import { Collections } from "../../models/collections"
import { avatarPath } from "../../models/user"

export type UpdateProfileParams = { uid: string; name?: string; photo?: "set" | "remove" }

/** Change le nom et la photo de profil. Le téléphone et les soldes ne se modifient pas ici. */
export default class UpdateProfileService {
  async call(
    params: UpdateProfileParams,
  ): Promise<{ name: string | null; photoPath: string | null }> {
    const userRef = db.collection(Collections.users).doc(params.uid)
    if (!(await userRef.get()).exists) throw new UserNotFoundException()

    const changes: { name?: string; photoPath?: string | null } = {}
    if (params.name !== undefined) changes.name = params.name

    const file = storage.bucket().file(avatarPath(params.uid))
    if (params.photo === "set") {
      const [exists] = await file.exists()
      if (!exists) throw new ProfilePhotoMissingException()
      changes.photoPath = avatarPath(params.uid)
    } else if (params.photo === "remove") {
      await file.delete({ ignoreNotFound: true })
      changes.photoPath = null
    }

    await userRef.update(changes)
    const user = (await userRef.get()).data() as { name: string; photoPath: string | null }
    return { name: user.name, photoPath: user.photoPath }
  }
}
