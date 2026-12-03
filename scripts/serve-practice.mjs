// A deployed discussion board can switch to the static concept without opening either database.
import { access } from "node:fs/promises"
import { homedir } from "node:os"
import { join } from "node:path"

let concept = process.argv.includes("--concept-only")
if (!concept && process.argv.includes("--public-trial")) {
    const directory = process.env.ORTAKSES_PUBLIC_DATA_DIR || join(homedir(), ".local", "share", "ortakses", "public-trial")
    try {
        await access(join(directory, "concept-only"))
        concept = true
    } catch (error) { if (error.code !== "ENOENT") throw error }
}
if (concept) await import("./serve-concept.mjs")
else await import("./serve-shared-trial.mjs")
