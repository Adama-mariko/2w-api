import { afterAll, beforeAll, beforeEach, describe, it } from "vitest"
import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing"
import { doc, getDoc, setDoc, updateDoc, deleteDoc } from "firebase/firestore"
import { createRulesEnv } from "../helpers/rules"

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await createRulesEnv()
})

afterAll(async () => {
  await env.cleanup()
})

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore()
    await setDoc(doc(db, "users/kofi"), { name: "Kofi", balance: 20_000 })
    await setDoc(doc(db, "users/ama"), { name: "Ama", balance: 5_000 })
    await setDoc(doc(db, "secrets/kofi"), { pinHash: "s1:aa:bb" })
    await setDoc(doc(db, "phones/+22890123456"), { uid: "kofi" })
    await setDoc(doc(db, "counters/users"), { last: 2 })
  })
})

describe("règles Firestore : utilisateurs", () => {
  it("laisse un utilisateur lire son propre profil", async () => {
    const db = env.authenticatedContext("kofi").firestore()
    await assertSucceeds(getDoc(doc(db, "users/kofi")))
  })

  it("refuse la lecture du profil d'un autre", async () => {
    const db = env.authenticatedContext("kofi").firestore()
    await assertFails(getDoc(doc(db, "users/ama")))
  })

  it("refuse toute lecture sans connexion", async () => {
    const db = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(db, "users/kofi")))
  })

  it("refuse qu'un client modifie son solde, même le sien", async () => {
    const db = env.authenticatedContext("kofi").firestore()
    await assertFails(updateDoc(doc(db, "users/kofi"), { balance: 999_999 }))
    await assertFails(setDoc(doc(db, "users/kofi"), { name: "Kofi", balance: 999_999 }))
    await assertFails(deleteDoc(doc(db, "users/kofi")))
  })

  it("refuse la création d'un profil par un client", async () => {
    const db = env.authenticatedContext("nouveau").firestore()
    await assertFails(setDoc(doc(db, "users/nouveau"), { name: "X", balance: 1_000_000 }))
  })

  it("ne montre jamais les secrets, les numéros ni les compteurs", async () => {
    const db = env.authenticatedContext("kofi").firestore()
    await assertFails(getDoc(doc(db, "secrets/kofi")))
    await assertFails(getDoc(doc(db, "phones/+22890123456")))
    await assertFails(getDoc(doc(db, "counters/users")))
    await assertFails(setDoc(doc(db, "secrets/kofi"), { pinHash: "x" }))
  })

  it("refuse les collections inconnues", async () => {
    const db = env.authenticatedContext("kofi").firestore()
    await assertFails(getDoc(doc(db, "autre/chose")))
    await assertFails(setDoc(doc(db, "autre/chose"), { a: 1 }))
  })
})
