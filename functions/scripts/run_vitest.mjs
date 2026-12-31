// Lance vitest depuis un dossier dont la lettre de lecteur est en majuscule (« C:\ »).
//
// Sous Windows, VS Code et certains terminaux donnent un dossier courant en « c:\ » minuscule.
// Vitest charge alors deux copies de lui-même (« c: » et « C: ») et plante au démarrage avec
// « Cannot read properties of undefined (reading 'config') ». Sous Linux et macOS, rien ne change.
import { spawnSync } from "node:child_process"

const cwd = process.cwd().replace(/^[a-z]:/, (drive) => drive.toUpperCase())
const result = spawnSync("npx", ["vitest", "run", "--pool=forks", ...process.argv.slice(2)], {
  cwd,
  stdio: "inherit",
  shell: true,
})
process.exit(result.status ?? 1)
