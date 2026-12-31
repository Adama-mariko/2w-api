import { beforeEach, describe, expect, it } from "vitest"
import { ProfilePhotoMissingException } from "../../src/exceptions/user/profile_photo_missing.exception"
import { UserNotFoundException } from "../../src/exceptions/user/user_not_found.exception"
import { storage } from "../../src/firebase"
import { avatarPath, type UserDoc } from "../../src/models/user"
import UpdateProfileService from "../../src/services/profile/update_profile.service"
import { catchError, clearFirestore, readDoc } from "../helpers/emulator"
import { createUser, setBalance } from "../helpers/factories"

const upload = (uid: string) =>
  storage.bucket().file(avatarPath(uid)).save(Buffer.from("jpeg"), { contentType: "image/jpeg" })

const exists = async (uid: string) => (await storage.bucket().file(avatarPath(uid)).exists())[0]

describe("UpdateProfileService", () => {
  beforeEach(clearFirestore)

  it("change le nom sans toucher au reste", async () => {
    const user = await createUser("Kofi Mensah")
    await setBalance(user.uid, 7_000)

    const result = await new UpdateProfileService().call({ uid: user.uid, name: "Kofi A. Mensah" })

    expect(result).toEqual({ name: "Kofi A. Mensah", photoPath: null })
    expect(await readDoc<UserDoc>(`users/${user.uid}`)).toMatchObject({
      name: "Kofi A. Mensah",
      phone: user.phone,
      userCode: user.userCode,
      balance: 7_000,
      blocked: false,
    })
  })

  it("enregistre la photo une fois envoyée", async () => {
    const user = await createUser()
    await upload(user.uid)

    const result = await new UpdateProfileService().call({ uid: user.uid, photo: "set" })

    expect(result.photoPath).toBe(`users/${user.uid}/avatar.jpg`)
    expect((await readDoc<UserDoc>(`users/${user.uid}`))?.photoPath).toBe(avatarPath(user.uid))
  })

  it("refuse d'enregistrer une photo qui n'a pas été envoyée", async () => {
    const user = await createUser()
    expect(
      await catchError(new UpdateProfileService().call({ uid: user.uid, photo: "set" })),
    ).toBeInstanceOf(ProfilePhotoMissingException)
    expect((await readDoc<UserDoc>(`users/${user.uid}`))?.photoPath).toBeNull()
  })

  it("ne change pas le nom quand la photo est refusée", async () => {
    const user = await createUser("Kofi Mensah")
    await catchError(
      new UpdateProfileService().call({ uid: user.uid, name: "Autre", photo: "set" }),
    )
    expect((await readDoc<UserDoc>(`users/${user.uid}`))?.name).toBe("Kofi Mensah")
  })

  it("retire la photo et supprime le fichier", async () => {
    const user = await createUser()
    await upload(user.uid)
    const service = new UpdateProfileService()
    await service.call({ uid: user.uid, photo: "set" })

    const result = await service.call({ uid: user.uid, photo: "remove" })

    expect(result.photoPath).toBeNull()
    expect(await exists(user.uid)).toBe(false)
  })

  it("retire une photo qui n'existe pas sans erreur", async () => {
    const user = await createUser()
    await expect(
      new UpdateProfileService().call({ uid: user.uid, photo: "remove" }),
    ).resolves.toEqual({ name: user.name, photoPath: null })
  })

  it("ne touche pas à la photo d'un autre utilisateur", async () => {
    const [a, b] = [await createUser("A"), await createUser("B")]
    await upload(a.uid)
    await upload(b.uid)
    await new UpdateProfileService().call({ uid: a.uid, photo: "remove" })

    expect(await exists(a.uid)).toBe(false)
    expect(await exists(b.uid)).toBe(true)
  })

  it("refuse un utilisateur inconnu", async () => {
    expect(
      await catchError(new UpdateProfileService().call({ uid: "inconnu", name: "Ama" })),
    ).toBeInstanceOf(UserNotFoundException)
  })
})
