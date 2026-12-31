import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing"

function hostAndPort(value: string | undefined, fallback: string): { host: string; port: number } {
  const [host, port] = (value ?? fallback).replace(/^https?:\/\//, "").split(":")
  return { host: host ?? "127.0.0.1", port: Number(port) }
}

export async function createRulesEnv(projectId = "demo-2w-rules"): Promise<RulesTestEnvironment> {
  const root = resolve(__dirname, "../../..")
  return initializeTestEnvironment({
    projectId,
    firestore: {
      ...hostAndPort(process.env.FIRESTORE_EMULATOR_HOST, "127.0.0.1:8080"),
      rules: readFileSync(resolve(root, "firestore.rules"), "utf8"),
    },
    storage: {
      ...hostAndPort(process.env.STORAGE_EMULATOR_HOST, "127.0.0.1:9199"),
      rules: readFileSync(resolve(root, "storage.rules"), "utf8"),
    },
  })
}
