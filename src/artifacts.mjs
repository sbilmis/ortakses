import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"

import { pins } from "./artifact-pins.mjs"
export { pins } from "./artifact-pins.mjs"

export const artifactDirectory = new URL("../.artifacts/", import.meta.url)
export const upstream = "https://snark-artifacts.pse.dev/semaphore/4.13.0/"
export function checkBytes(name, bytes) {
    if (createHash("sha256").update(bytes).digest("hex") !== pins[name]) {
        throw new Error("Unexpected digest for " + name)
    }
    return bytes
}

export async function readArtifacts() {
    async function read(name) {
        const bytes = await readFile(new URL(name, artifactDirectory))
        return checkBytes(name, bytes)
    }
    return { wasm: await read("semaphore-4.wasm"), zkey: await read("semaphore-4.zkey") }
}
