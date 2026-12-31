import { afterAll, beforeAll, beforeEach, describe, it } from "vitest"
import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing"
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from "firebase/firestore"
import { ref, uploadBytes, getBytes, deleteObject } from "firebase/storage"
import { createRulesEnv } from "../helpers/rules"

let env: RulesTestEnvironment
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9])

beforeAll(async () => {
  env = await createRulesEnv()
})

afterAll(async () => {
  await env.cleanup()
})

beforeEach(async () => {
  await env.clearFirestore()
  await env.clearStorage()
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore()
    await setDoc(doc(db, "users/kofi"), { name: "Kofi", balance: 20_000 })
    await setDoc(doc(db, "users/ama"), { name: "Ama", balance: 5_000 })
    await setDoc(doc(db, "secrets/kofi"), { pinHash: "s1:aa:bb" })
    await setDoc(doc(db, "phones/+22890123456"), { uid: "kofi" })
    await setDoc(doc(db, "counters/users"), { last: 2 })
    await setDoc(doc(db, "merchantCodes/2W-WW001"), { uid: "ama" })
    await setDoc(doc(db, "merchants/ama"), { uid: "ama", status: "pending", idFrontPath: "x" })
    await setDoc(doc(db, "notifications/n1"), { uid: "kofi", title: "Cash reçu", read: false })
    await setDoc(doc(db, "notifications/n2"), { uid: "ama", title: "Autre", read: false })
    await setDoc(doc(db, "expenses/e1"), { uid: "kofi", label: "Transport", amount: 3_000 })
    await setDoc(doc(db, "transactions/t1"), {
      participants: ["kofi", "ama"],
      status: "success",
      amount: 5_000,
    })
    await context
      .storage()
      .ref("merchants/ama/id_front.jpg")
      .put(jpeg, { contentType: "image/jpeg" })
  })
})

describe("règles Firestore : utilisateurs", () => {
  it("laisse un utilisateur lire son propre profil, pas celui d'un autre", async () => {
    const db = env.authenticatedContext("kofi").firestore()
    await assertSucceeds(getDoc(doc(db, "users/kofi")))
    await assertFails(getDoc(doc(db, "users/ama")))
  })

  it("laisse un administrateur lire tous les profils", async () => {
    const db = env.authenticatedContext("boss", { admin: true }).firestore()
    await assertSucceeds(getDoc(doc(db, "users/kofi")))
    await assertSucceeds(getDoc(doc(db, "users/ama")))
  })

  it("refuse toute lecture sans connexion", async () => {
    const db = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(db, "users/kofi")))
  })

  it("refuse qu'un client modifie un solde, même le sien, ou crée un profil", async () => {
    const db = env.authenticatedContext("kofi").firestore()
    await assertFails(updateDoc(doc(db, "users/kofi"), { balance: 999_999 }))
    await assertFails(setDoc(doc(db, "users/kofi"), { name: "Kofi", balance: 999_999 }))
    await assertFails(deleteDoc(doc(db, "users/kofi")))
    await assertFails(setDoc(doc(db, "users/nouveau"), { name: "X", balance: 1_000_000 }))
  })

  it("refuse la modification d'un solde même à un administrateur", async () => {
    const db = env.authenticatedContext("boss", { admin: true }).firestore()
    await assertFails(updateDoc(doc(db, "users/kofi"), { balance: 999_999 }))
  })

  it("ne montre jamais les secrets, les numéros, les compteurs ni les codes marchands", async () => {
    const db = env.authenticatedContext("kofi").firestore()
    const admin = env.authenticatedContext("boss", { admin: true }).firestore()
    for (const path of [
      "secrets/kofi",
      "phones/+22890123456",
      "counters/users",
      "merchantCodes/2W-WW001",
    ]) {
      await assertFails(getDoc(doc(db, path)))
      await assertFails(getDoc(doc(admin, path)))
    }
    await assertFails(setDoc(doc(db, "secrets/kofi"), { pinHash: "x" }))
  })

  it("refuse les collections inconnues", async () => {
    const db = env.authenticatedContext("kofi").firestore()
    await assertFails(getDoc(doc(db, "autre/chose")))
    await assertFails(setDoc(doc(db, "autre/chose"), { a: 1 }))
  })
})

describe("règles Firestore : marchands", () => {
  it("laisse le marchand et l'administration lire la demande, pas un tiers", async () => {
    await assertSucceeds(getDoc(doc(env.authenticatedContext("ama").firestore(), "merchants/ama")))
    await assertSucceeds(
      getDoc(doc(env.authenticatedContext("boss", { admin: true }).firestore(), "merchants/ama")),
    )
    await assertFails(getDoc(doc(env.authenticatedContext("kofi").firestore(), "merchants/ama")))
  })

  it("refuse qu'un client valide lui-même sa demande", async () => {
    const db = env.authenticatedContext("ama").firestore()
    await assertFails(updateDoc(doc(db, "merchants/ama"), { status: "validated" }))
    await assertFails(setDoc(doc(db, "merchants/ama"), { status: "validated" }))
  })
})

describe("règles Firestore : transactions", () => {
  it("laisse chaque partie et l'administration lire la transaction, pas un tiers", async () => {
    await assertSucceeds(
      getDoc(doc(env.authenticatedContext("kofi").firestore(), "transactions/t1")),
    )
    await assertSucceeds(
      getDoc(doc(env.authenticatedContext("ama").firestore(), "transactions/t1")),
    )
    await assertSucceeds(
      getDoc(doc(env.authenticatedContext("boss", { admin: true }).firestore(), "transactions/t1")),
    )
    await assertFails(
      getDoc(doc(env.authenticatedContext("intrus").firestore(), "transactions/t1")),
    )
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), "transactions/t1")))
  })

  it("refuse toute écriture, y compris par l'administration", async () => {
    for (const db of [
      env.authenticatedContext("kofi").firestore(),
      env.authenticatedContext("boss", { admin: true }).firestore(),
    ]) {
      await assertFails(updateDoc(doc(db, "transactions/t1"), { amount: 1 }))
      await assertFails(setDoc(doc(db, "transactions/t2"), { participants: ["kofi"], amount: 9 }))
      await assertFails(deleteDoc(doc(db, "transactions/t1")))
    }
  })
})

describe("règles Firestore : appareils", () => {
  it("cache les jetons de notification à tout le monde, même à leur propriétaire", async () => {
    for (const db of [
      env.authenticatedContext("kofi").firestore(),
      env.authenticatedContext("boss", { admin: true }).firestore(),
    ]) {
      await assertFails(getDoc(doc(db, "devices/kofi")))
      await assertFails(setDoc(doc(db, "devices/kofi"), { tokens: ["x"] }))
    }
  })
})

describe("règles Firestore : notifications", () => {
  it("laisse lire ses propres notifications seulement", async () => {
    const db = env.authenticatedContext("kofi").firestore()
    await assertSucceeds(getDoc(doc(db, "notifications/n1")))
    await assertFails(getDoc(doc(db, "notifications/n2")))
  })

  it("laisse seulement les marquer comme lues", async () => {
    const db = env.authenticatedContext("kofi").firestore()
    await assertSucceeds(updateDoc(doc(db, "notifications/n1"), { read: true }))
    await assertFails(updateDoc(doc(db, "notifications/n1"), { read: "oui" }))
    await assertFails(
      updateDoc(doc(db, "notifications/n1"), { title: "Cash reçu + 1 000 000 FCFA" }),
    )
    await assertFails(updateDoc(doc(db, "notifications/n2"), { read: true }))
    await assertFails(deleteDoc(doc(db, "notifications/n1")))
    await assertFails(setDoc(doc(db, "notifications/n3"), { uid: "kofi", read: false }))
  })
})

describe("règles Storage : photo de profil", () => {
  const meta = { contentType: "image/jpeg" }

  it("laisse l'utilisateur envoyer et relire sa photo", async () => {
    const storage = env.authenticatedContext("kofi").storage()
    await assertSucceeds(uploadBytes(ref(storage, "users/kofi/avatar.jpg"), jpeg, meta))
    await assertSucceeds(getBytes(ref(storage, "users/kofi/avatar.jpg")))
    await assertSucceeds(uploadBytes(ref(storage, "users/kofi/avatar.jpg"), jpeg, meta))
  })

  it("laisse l'équipe 2W la lire, pas les autres utilisateurs", async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await uploadBytes(ref(context.storage(), "users/ama/avatar.jpg"), jpeg, meta)
    })
    await assertSucceeds(
      getBytes(
        ref(env.authenticatedContext("boss", { admin: true }).storage(), "users/ama/avatar.jpg"),
      ),
    )
    await assertFails(
      getBytes(ref(env.authenticatedContext("kofi").storage(), "users/ama/avatar.jpg")),
    )
    await assertFails(getBytes(ref(env.unauthenticatedContext().storage(), "users/ama/avatar.jpg")))
  })

  it("refuse d'écrire chez un autre, hors connexion, ou sous un autre nom", async () => {
    const storage = env.authenticatedContext("kofi").storage()
    await assertFails(uploadBytes(ref(storage, "users/ama/avatar.jpg"), jpeg, meta))
    await assertFails(uploadBytes(ref(storage, "users/kofi/virus.jpg"), jpeg, meta))
    await assertFails(
      uploadBytes(ref(env.unauthenticatedContext().storage(), "users/kofi/avatar.jpg"), jpeg, meta),
    )
  })

  it("refuse un fichier trop lourd ou qui n'est pas un JPEG", async () => {
    const storage = env.authenticatedContext("kofi").storage()
    await assertFails(
      uploadBytes(ref(storage, "users/kofi/avatar.jpg"), new Uint8Array(2 * 1024 * 1024 + 1), meta),
    )
    await assertFails(
      uploadBytes(ref(storage, "users/kofi/avatar.jpg"), jpeg, { contentType: "image/png" }),
    )
  })

  it("refuse la suppression directe", async () => {
    const storage = env.authenticatedContext("kofi").storage()
    await assertSucceeds(uploadBytes(ref(storage, "users/kofi/avatar.jpg"), jpeg, meta))
    await assertFails(deleteObject(ref(storage, "users/kofi/avatar.jpg")))
  })
})

describe("règles Storage : pièces du marchand", () => {
  const meta = { contentType: "image/jpeg" }

  it("laisse le marchand envoyer ses trois pièces", async () => {
    const storage = env.authenticatedContext("kofi").storage()
    for (const file of ["id_front.jpg", "id_back.jpg", "photo.jpg"]) {
      await assertSucceeds(uploadBytes(ref(storage, `merchants/kofi/${file}`), jpeg, meta))
    }
  })

  it("refuse l'envoi dans le dossier d'un autre ou sans connexion", async () => {
    await assertFails(
      uploadBytes(
        ref(env.authenticatedContext("kofi").storage(), "merchants/ama/photo.jpg"),
        jpeg,
        meta,
      ),
    )
    await assertFails(
      uploadBytes(
        ref(env.unauthenticatedContext().storage(), "merchants/kofi/photo.jpg"),
        jpeg,
        meta,
      ),
    )
  })

  it("refuse un autre nom de fichier ou un autre type", async () => {
    const storage = env.authenticatedContext("kofi").storage()
    await assertFails(uploadBytes(ref(storage, "merchants/kofi/virus.jpg"), jpeg, meta))
    await assertFails(
      uploadBytes(ref(storage, "merchants/kofi/photo.jpg"), jpeg, {
        contentType: "application/pdf",
      }),
    )
  })

  it("refuse un fichier de plus de 5 Mo", async () => {
    const storage = env.authenticatedContext("kofi").storage()
    const big = new Uint8Array(5 * 1024 * 1024 + 1)
    await assertFails(uploadBytes(ref(storage, "merchants/kofi/photo.jpg"), big, meta))
  })

  it("ne laisse lire la CNI qu'à l'administration, pas même à son propriétaire", async () => {
    await assertFails(
      getBytes(ref(env.authenticatedContext("ama").storage(), "merchants/ama/id_front.jpg")),
    )
    await assertFails(
      getBytes(ref(env.authenticatedContext("kofi").storage(), "merchants/ama/id_front.jpg")),
    )
    await assertFails(
      getBytes(ref(env.unauthenticatedContext().storage(), "merchants/ama/id_front.jpg")),
    )
    await assertSucceeds(
      getBytes(
        ref(
          env.authenticatedContext("boss", { admin: true }).storage(),
          "merchants/ama/id_front.jpg",
        ),
      ),
    )
  })

  it("refuse la suppression par un client", async () => {
    const storage = env.authenticatedContext("ama").storage()
    await assertFails(deleteObject(ref(storage, "merchants/ama/id_front.jpg")))
  })

  it("refuse tout autre chemin", async () => {
    const storage = env.authenticatedContext("kofi").storage()
    await assertFails(uploadBytes(ref(storage, "autre/fichier.jpg"), jpeg, meta))
  })
})
