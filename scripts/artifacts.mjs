import { mkdir, readFile, rename, writeFile, rm } from "node:fs/promises"
import { randomUUID } from "node:crypto"
import { artifactDirectory, checkBytes, pins, upstream } from "../src/artifacts.mjs"

await mkdir(artifactDirectory, { recursive: true, mode: 0o700 })
for (const name of Object.keys(pins)) {
    const target = new URL(name, artifactDirectory)
    try {
        checkBytes(name, await readFile(target))
    } catch (error) {
        if (error.code !== "ENOENT") throw error
        const response = await fetch(upstream + name, { signal: AbortSignal.timeout(90000) })
        if (!response.ok) throw new Error("Artifact download failed: HTTP " + response.status)
        const bytes = checkBytes(name, new Uint8Array(await response.arrayBuffer()))
        const temporary = new URL(name + "." + randomUUID(), artifactDirectory)
        try {
            await writeFile(temporary, bytes, { flag: "wx", mode: 0o600 })
            await rename(temporary, target)
        } finally {
            await rm(temporary, { force: true })
        }
    }
    console.log("Verified " + name)
}
