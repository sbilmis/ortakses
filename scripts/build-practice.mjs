import { mkdir, copyFile, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { build } from "esbuild"
import { readArtifacts } from "../src/artifacts.mjs"

import { starterCandidates } from "../practice/starter-candidates.mjs"

const root = new URL("../", import.meta.url)
const out = new URL(".practice-site/", root)
const artifacts = await readArtifacts()
await mkdir(out, { recursive: true })
await writeFile(new URL("candidates.json", out), JSON.stringify(starterCandidates()))
await build({
    entryPoints: [fileURLToPath(new URL("practice/round.mjs", root))],
    outfile: fileURLToPath(new URL("round.js", out)),
    platform: "browser", bundle: true, format: "iife", target: "es2022", minify: true,
    legalComments: "linked"
})
await build({
    entryPoints: [fileURLToPath(new URL("src/shared-trial.mjs", root))],
    outfile: fileURLToPath(new URL("server/shared-trial.mjs", out)),
    platform: "node", bundle: true, format: "esm", target: "node24"
})
for (const name of ["index.html", "practice.css", "controls.js", "shared.html", "shared.js"]) {
    await copyFile(new URL("practice/" + name, root), new URL(name, out))
}
await copyFile(new URL("node_modules/sql.js/dist/sql-wasm-browser.wasm", root), new URL("sql-wasm-browser.wasm", out))
await writeFile(new URL("semaphore-4.wasm", out), artifacts.wasm)
await writeFile(new URL("semaphore-4.zkey", out), artifacts.zkey)
console.log("Private practice files are ready in .practice-site/")
