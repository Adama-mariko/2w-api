import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing"

export async function createRulesEnv(): Promise<RulesTestEnvironment> {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080").split(":")
  return initializeTestEnvironment({
    projectId: "demo-2w-rules",
    firestore: {
      host,
      port: Number(port),
      rules: readFileSync(resolve(__dirname, "../../../firestore.rules"), "utf8"),
    },
  })
}
