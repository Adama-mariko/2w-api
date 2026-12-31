import { beforeEach, describe, expect, it } from "vitest"
import { AccountBlockedException } from "../../src/exceptions/auth/account_blocked.exception"
import { MerchantAlreadyExistsException } from "../../src/exceptions/merchant/merchant_already_exists.exception"
import { MerchantFilesMissingException } from "../../src/exceptions/merchant/merchant_files_missing.exception"
import { MerchantNotFoundException } from "../../src/exceptions/merchant/merchant_not_found.exception"
import { MerchantNotPendingException } from "../../src/exceptions/merchant/merchant_not_pending.exception"
import { MerchantRequestNotFoundException } from "../../src/exceptions/merchant/merchant_request_not_found.exception"
import { db, storage } from "../../src/firebase"
import { merchantFilePaths, type MerchantDoc } from "../../src/models/merchant"
import type { NotificationDoc } from "../../src/models/notification"
import ApproveMerchantService from "../../src/services/merchant/approve_merchant.service"
import BecomeMerchantService from "../../src/services/merchant/become_merchant.service"
import LookupMerchantService from "../../src/services/merchant/lookup_merchant.service"
import PurgeMerchantFilesService from "../../src/services/merchant/purge_merchant_files.service"
import RejectMerchantService from "../../src/services/merchant/reject_merchant.service"
import { catchError, clearFirestore, readDoc } from "../helpers/emulator"
import { createPendingMerchant, createUser, uploadMerchantFiles } from "../helpers/factories"

const admin = "admin-1"

describe("merchant", () => {
  beforeEach(clearFirestore)

  describe("becomeMerchant", () => {
    it("enregistre la demande en attente, sans ID marchand", async () => {
      const user = await createUser()
      await uploadMerchantFiles(user.uid)

      const result = await new BecomeMerchantService().call({
        uid: user.uid,
        shopName: "Boutique Ama",
        location: "Grand Marché, Lomé",
      })

      expect(result.status).toBe("pending")
      const merchant = await readDoc<MerchantDoc>(`merchants/${user.uid}`)
      expect(merchant).toMatchObject({
        uid: user.uid,
        shopName: "Boutique Ama",
        location: "Grand Marché, Lomé",
        status: "pending",
        merchantCode: null,
        rejectionReason: null,
      })
    })

    it("refuse la demande si une pièce manque et dit laquelle", async () => {
      const user = await createUser()
      await uploadMerchantFiles(user.uid, ["id_front.jpg", "photo.jpg"])

      const error = await catchError(
        new BecomeMerchantService().call({ uid: user.uid, shopName: "Ama", location: "Lomé" }),
      )
      expect(error).toBeInstanceOf(MerchantFilesMissingException)
      expect((error as MerchantFilesMissingException).extras).toEqual({
        missing: [merchantFilePaths(user.uid).idBackPath],
      })
      expect(await readDoc(`merchants/${user.uid}`)).toBeUndefined()
    })

    it("refuse une deuxième demande tant que la première n'est pas refusée", async () => {
      const user = await createPendingMerchant()
      const error = await catchError(
        new BecomeMerchantService().call({ uid: user.uid, shopName: "Autre", location: "Lomé" }),
      )
      expect(error).toBeInstanceOf(MerchantAlreadyExistsException)
    })

    it("refuse un compte bloqué par l'administrateur", async () => {
      const user = await createUser()
      await uploadMerchantFiles(user.uid)
      await db.doc(`users/${user.uid}`).update({ blocked: true })

      const error = await catchError(
        new BecomeMerchantService().call({ uid: user.uid, shopName: "Ama", location: "Lomé" }),
      )
      expect(error).toBeInstanceOf(AccountBlockedException)
    })

    it("permet de renvoyer une demande refusée", async () => {
      const user = await createPendingMerchant()
      await new RejectMerchantService().call({
        merchantUid: user.uid,
        adminUid: admin,
        reason: "CNI verso floue",
      })

      await new BecomeMerchantService().call({
        uid: user.uid,
        shopName: "Boutique Ama 2",
        location: "Lomé",
      })

      expect(await readDoc<MerchantDoc>(`merchants/${user.uid}`)).toMatchObject({
        status: "pending",
        shopName: "Boutique Ama 2",
        rejectionReason: null,
      })
    })
  })

  describe("approveMerchant", () => {
    it("valide la demande, attribue 2W-WW001 et prévient le marchand", async () => {
      const user = await createPendingMerchant()
      const result = await new ApproveMerchantService().call({
        merchantUid: user.uid,
        adminUid: admin,
      })

      expect(result.merchantCode).toBe("2W-WW001")
      expect(await readDoc<MerchantDoc>(`merchants/${user.uid}`)).toMatchObject({
        status: "validated",
        merchantCode: "2W-WW001",
        reviewedBy: admin,
      })
      expect(await readDoc(`merchantCodes/2W-WW001`)).toEqual({ uid: user.uid })

      const notifications = await db.collection("notifications").where("uid", "==", user.uid).get()
      expect(notifications.docs.map((d) => d.data() as NotificationDoc)).toMatchObject([
        {
          type: "merchant_validated",
          title: "Compte marchand activé",
          body: "Votre ID : 2W-WW001",
        },
      ])
    })

    it("attribue des ID distincts quand plusieurs validations arrivent ensemble", async () => {
      const merchants = []
      for (let i = 0; i < 5; i++) merchants.push(await createPendingMerchant(`Boutique ${i}`))

      const results = await Promise.all(
        merchants.map((m) =>
          new ApproveMerchantService().call({ merchantUid: m.uid, adminUid: admin }),
        ),
      )

      const codes = results.map((r) => r.merchantCode).sort()
      expect(codes).toEqual(["2W-WW001", "2W-WW002", "2W-WW003", "2W-WW004", "2W-WW005"])
    })

    it("ne valide pas deux fois la même demande", async () => {
      const user = await createPendingMerchant()
      await new ApproveMerchantService().call({ merchantUid: user.uid, adminUid: admin })

      const error = await catchError(
        new ApproveMerchantService().call({ merchantUid: user.uid, adminUid: admin }),
      )
      expect(error).toBeInstanceOf(MerchantNotPendingException)
      expect((await db.collection("merchantCodes").get()).size).toBe(1)
    })

    it("signale une demande inconnue", async () => {
      const error = await catchError(
        new ApproveMerchantService().call({ merchantUid: "inconnu", adminUid: admin }),
      )
      expect(error).toBeInstanceOf(MerchantRequestNotFoundException)
    })
  })

  describe("rejectMerchant", () => {
    it("refuse avec un motif que le marchand pourra lire, sans attribuer d'ID", async () => {
      const user = await createPendingMerchant()
      await new RejectMerchantService().call({
        merchantUid: user.uid,
        adminUid: admin,
        reason: "La photo de la CNI verso est floue.",
      })

      expect(await readDoc<MerchantDoc>(`merchants/${user.uid}`)).toMatchObject({
        status: "rejected",
        merchantCode: null,
        rejectionReason: "La photo de la CNI verso est floue.",
      })
      expect((await db.collection("merchantCodes").get()).size).toBe(0)
    })

    it("ne refuse pas un marchand déjà validé", async () => {
      const user = await createPendingMerchant()
      await new ApproveMerchantService().call({ merchantUid: user.uid, adminUid: admin })

      const error = await catchError(
        new RejectMerchantService().call({
          merchantUid: user.uid,
          adminUid: admin,
          reason: "Trop tard",
        }),
      )
      expect(error).toBeInstanceOf(MerchantNotPendingException)
    })
  })

  describe("lookupMerchant", () => {
    it("montre la boutique d'un marchand validé", async () => {
      const user = await createPendingMerchant("Boutique Ama", "Grand Marché")
      await new ApproveMerchantService().call({ merchantUid: user.uid, adminUid: admin })

      await expect(new LookupMerchantService().call("2W-WW001")).resolves.toEqual({
        merchantCode: "2W-WW001",
        shopName: "Boutique Ama",
        location: "Grand Marché",
      })
    })

    it("ne trouve ni un ID inconnu, ni un marchand suspendu ou bloqué", async () => {
      const user = await createPendingMerchant()
      await new ApproveMerchantService().call({ merchantUid: user.uid, adminUid: admin })

      expect(await catchError(new LookupMerchantService().call("2W-WW099"))).toBeInstanceOf(
        MerchantNotFoundException,
      )

      await db.doc(`merchants/${user.uid}`).update({ status: "suspended" })
      expect(await catchError(new LookupMerchantService().call("2W-WW001"))).toBeInstanceOf(
        MerchantNotFoundException,
      )

      await db.doc(`merchants/${user.uid}`).update({ status: "validated" })
      await db.doc(`users/${user.uid}`).update({ blocked: true })
      expect(await catchError(new LookupMerchantService().call("2W-WW001"))).toBeInstanceOf(
        MerchantNotFoundException,
      )
    })
  })

  describe("purge des fichiers", () => {
    it("supprime la CNI et la photo du marchand", async () => {
      const user = await createPendingMerchant()
      const files = merchantFilePaths(user.uid)
      const bucket = storage.bucket()
      expect((await bucket.file(files.idFrontPath).exists())[0]).toBe(true)

      await new PurgeMerchantFilesService().call(user.uid)

      for (const path of [files.idFrontPath, files.idBackPath, files.photoPath]) {
        expect((await bucket.file(path).exists())[0]).toBe(false)
      }
    })

    it("laisse intacts les fichiers des autres marchands", async () => {
      const first = await createPendingMerchant("Un")
      const second = await createPendingMerchant("Deux")

      await new PurgeMerchantFilesService().call(first.uid)

      const other = merchantFilePaths(second.uid)
      expect((await storage.bucket().file(other.idFrontPath).exists())[0]).toBe(true)
    })
  })
})
