import { randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto"
import { PIN_LENGTH } from "../config"

const VERSION = "s1"
const KEY_LENGTH = 32
const SCRYPT_OPTIONS = { N: 16_384, r: 8, p: 1 } as const

/**
 * Le « poivre » est un secret côté serveur (Secret Manager). Sans lui, une base volée
 * permettrait de retrouver un PIN à 4 chiffres en quelques secondes.
 */
function pepper(): string {
  const value = process.env.PIN_PEPPER
  if (!value) {
    // Mieux vaut échouer que hacher avec un poivre vide : la fonction doit déclarer le secret.
    throw new Error("PIN_PEPPER est absent : la fonction doit déclarer le secret PIN_PEPPER.")
  }
  return value
}

function derive(pin: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(`${pin}${pepper()}`, salt, KEY_LENGTH, SCRYPT_OPTIONS, (error, key) => {
      if (error) reject(error)
      else resolve(key)
    })
  })
}

export function isValidPin(pin: string): boolean {
  return new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin)
}

export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await derive(pin, salt)
  return `${VERSION}:${salt.toString("hex")}:${key.toString("hex")}`
}

export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  const [version, saltHex, keyHex] = stored.split(":")
  if (version !== VERSION || !saltHex || !keyHex) return false

  const expected = Buffer.from(keyHex, "hex")
  const actual = await derive(pin, Buffer.from(saltHex, "hex"))
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

let dummyHash: Promise<string> | undefined

/** Fait le même travail qu'une vraie vérification, pour ne pas révéler qu'un numéro est inconnu. */
export async function burnPinVerification(pin: string): Promise<void> {
  dummyHash ??= hashPin("0000")
  await verifyPin(pin, await dummyHash)
}

export function generateTemporaryPin(): string {
  return String(randomInt(0, 10 ** PIN_LENGTH)).padStart(PIN_LENGTH, "0")
}
