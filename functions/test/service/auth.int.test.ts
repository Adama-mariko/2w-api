import { beforeEach, describe, expect, it } from "vitest"
import { Timestamp } from "firebase-admin/firestore"
import { PhoneAlreadyRegisteredException } from "../../src/exceptions/auth/phone_already_registered.exception"
import { AccountBlockedException } from "../../src/exceptions/auth/account_blocked.exception"
import { AccountLockedException } from "../../src/exceptions/auth/account_locked.exception"
import { InvalidCredentialsException } from "../../src/exceptions/auth/invalid_credentials.exception"
import { NewPinSameAsCurrentException } from "../../src/exceptions/auth/new_pin_same_as_current.exception"
import { PinIncorrectException } from "../../src/exceptions/auth/pin_incorrect.exception"
import { db } from "../../src/firebase"
import type { SecretDoc, UserDoc } from "../../src/models/user"
import ChangePinService from "../../src/services/auth/change_pin.service"
import CheckPhoneService from "../../src/services/auth/check_phone.service"
import LoginService from "../../src/services/auth/login.service"
import RegisterService from "../../src/services/auth/register.service"
import { catchError, clearFirestore, readDoc } from "../helpers/emulator"

const kofi = { name: "Kofi Mensah", phone: "+22890123456", pin: "1234" }

async function registerKofi() {
  return new RegisterService().call(kofi)
}

describe("auth", () => {
  beforeEach(clearFirestore)

  describe("checkPhone", () => {
    it("dit si le numéro a un compte", async () => {
      const service = new CheckPhoneService()
      expect(await service.call({ phone: kofi.phone })).toEqual({ exists: false })

      await registerKofi()

      expect(await service.call({ phone: kofi.phone })).toEqual({ exists: true })
      expect(await service.call({ phone: "+22891111111" })).toEqual({ exists: false })
    })

    it("ne renvoie rien d'autre que « exists » (aucun nom, ID ni solde)", async () => {
      await registerKofi()

      const result = await new CheckPhoneService().call({ phone: kofi.phone })

      expect(Object.keys(result)).toEqual(["exists"])
    })
  })

  describe("register", () => {
    it("crée le compte avec un solde de 0 et un identifiant 2W-US001", async () => {
      const result = await registerKofi()

      expect(result.userCode).toBe("2W-US001")
      expect(result.token).toBeTruthy()

      const user = await readDoc<UserDoc>(`users/${result.uid}`)
      expect(user).toMatchObject({
        name: "Kofi Mensah",
        phone: "+22890123456",
        userCode: "2W-US001",
        balance: 0,
        blocked: false,
        mustChangePin: false,
      })
    })

    it("ne stocke le PIN que haché, dans un document séparé", async () => {
      const { uid } = await registerKofi()

      const user = await readDoc<Record<string, unknown>>(`users/${uid}`)
      expect(JSON.stringify(user)).not.toContain("pinHash")

      const secret = await readDoc<SecretDoc>(`secrets/${uid}`)
      expect(secret?.pinHash).toMatch(/^s1:/)
      expect(secret?.pinHash).not.toContain("1234")
      expect(secret?.pinAttempts).toBe(0)
    })

    it("numérote les utilisateurs sans doublon", async () => {
      const first = await registerKofi()
      const second = await new RegisterService().call({ ...kofi, phone: "+22891000000" })
      expect([first.userCode, second.userCode]).toEqual(["2W-US001", "2W-US002"])
    })

    it("refuse un numéro déjà inscrit", async () => {
      await registerKofi()
      expect(await catchError(registerKofi())).toBeInstanceOf(PhoneAlreadyRegisteredException)
    })

    it("laisse passer une seule inscription quand deux arrivent en même temps", async () => {
      const results = await Promise.allSettled([registerKofi(), registerKofi(), registerKofi()])
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1)

      const users = await db.collection("users").get()
      expect(users.size).toBe(1)
    })
  })

  describe("login", () => {
    it("connecte avec le bon PIN et renvoie un jeton", async () => {
      const { uid } = await registerKofi()
      const result = await new LoginService().call({ phone: kofi.phone, pin: kofi.pin })
      expect(result).toMatchObject({ uid, mustChangePin: false })
      expect(result.token).toBeTruthy()
    })

    it("répond pareil pour un numéro inconnu", async () => {
      const error = await catchError(
        new LoginService().call({ phone: "+22899999999", pin: "1234" }),
      )
      expect(error).toBeInstanceOf(InvalidCredentialsException)
    })

    it("décompte les essais restants puis bloque 15 minutes au 3e PIN faux", async () => {
      await registerKofi()
      const login = (pin: string) => new LoginService().call({ phone: kofi.phone, pin })

      const first = await catchError(login("0000"))
      expect(first).toBeInstanceOf(PinIncorrectException)
      expect((first as PinIncorrectException).extras).toEqual({ attemptsLeft: 2 })

      const second = await catchError(login("0000"))
      expect((second as PinIncorrectException).extras).toEqual({ attemptsLeft: 1 })

      const before = Date.now()
      const third = await catchError(login("0000"))
      expect(third).toBeInstanceOf(AccountLockedException)
      const lockedUntil = (third as AccountLockedException).extras?.lockedUntil as number
      expect(lockedUntil - before).toBeGreaterThan(14 * 60_000)
      expect(lockedUntil - before).toBeLessThanOrEqual(15 * 60_000 + 5_000)
    })

    it("refuse même le bon PIN pendant le blocage", async () => {
      await registerKofi()
      for (let i = 0; i < 3; i++) {
        await catchError(new LoginService().call({ phone: kofi.phone, pin: "0000" }))
      }
      const error = await catchError(new LoginService().call(kofi))
      expect(error).toBeInstanceOf(AccountLockedException)
    })

    it("remet le compteur à zéro après une connexion réussie", async () => {
      const { uid } = await registerKofi()
      await catchError(new LoginService().call({ phone: kofi.phone, pin: "0000" }))
      await new LoginService().call(kofi)

      const secret = await readDoc<SecretDoc>(`secrets/${uid}`)
      expect(secret?.pinAttempts).toBe(0)
    })

    it("accepte à nouveau le bon PIN quand le blocage est expiré", async () => {
      const { uid } = await registerKofi()
      await db
        .doc(`secrets/${uid}`)
        .update({ lockedUntil: Timestamp.fromMillis(Date.now() - 1_000) })

      await expect(new LoginService().call(kofi)).resolves.toMatchObject({ uid })
    })

    it("refuse un compte bloqué par l'administrateur", async () => {
      const { uid } = await registerKofi()
      await db.doc(`users/${uid}`).update({ blocked: true })

      const error = await catchError(new LoginService().call(kofi))
      expect(error).toBeInstanceOf(AccountBlockedException)
    })

    it("signale qu'un nouveau PIN est à choisir après une réinitialisation", async () => {
      const { uid } = await registerKofi()
      await db.doc(`users/${uid}`).update({ mustChangePin: true })

      const result = await new LoginService().call(kofi)
      expect(result.mustChangePin).toBe(true)
    })
  })

  describe("changePin", () => {
    it("remplace le PIN et lève l'obligation de le changer", async () => {
      const { uid } = await registerKofi()
      await db.doc(`users/${uid}`).update({ mustChangePin: true })

      await new ChangePinService().call({ uid, currentPin: "1234", newPin: "9876" })

      expect((await readDoc<UserDoc>(`users/${uid}`))?.mustChangePin).toBe(false)
      expect(await catchError(new LoginService().call(kofi))).toBeInstanceOf(PinIncorrectException)
      await expect(
        new LoginService().call({ phone: kofi.phone, pin: "9876" }),
      ).resolves.toMatchObject({ uid })
    })

    it("refuse un mauvais PIN actuel et compte l'essai", async () => {
      const { uid } = await registerKofi()
      const error = await catchError(
        new ChangePinService().call({ uid, currentPin: "0000", newPin: "9876" }),
      )
      expect(error).toBeInstanceOf(PinIncorrectException)
      expect((await readDoc<SecretDoc>(`secrets/${uid}`))?.pinAttempts).toBe(1)
    })

    it("refuse un nouveau PIN identique à l'ancien", async () => {
      const { uid } = await registerKofi()
      const error = await catchError(
        new ChangePinService().call({ uid, currentPin: "1234", newPin: "1234" }),
      )
      expect(error).toBeInstanceOf(NewPinSameAsCurrentException)
    })
  })
})
