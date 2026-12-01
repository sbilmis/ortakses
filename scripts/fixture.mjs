// Local synthetic operator/client harness. Each service call opens only its own
// DB in a separate process. The harness is trusted and never deployed.
import { spawn } from "node:child_process"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { Identity } from "@semaphore-protocol/identity"

export function call(service, command, database, request = {}) {
    const script = fileURLToPath(new URL("../bin/" + service + ".mjs", import.meta.url))
    return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [script, command, database], { stdio: ["pipe", "pipe", "pipe"] })
        let output = ""
        child.stdout.setEncoding("utf8").on("data", chunk => { output += chunk })
        child.stderr.resume()
        child.once("error", reject)
        child.stdin.on("error", reject)
        child.once("close", code => {
            if (code !== 0) return reject(new Error(service + " command failed"))
            try {
                resolve(JSON.parse(output))
            } catch (error) {
                reject(error)
            }
        })
        child.stdin.end(JSON.stringify(request))
    })
}

export async function createFixture() {
    const directory = await mkdtemp(join(tmpdir(), "ortakses-"))
    const issuerDb = join(directory, "eligibility.sqlite")
    const voterDb = join(directory, "participation.sqlite")
    const cleanup = () => rm(directory, { recursive: true, force: true })
    try {
        const tickets = await call("eligibility", "init", issuerDb)
        const enroll = (subject, identity) => call("eligibility", "enroll", issuerDb, {
            subject,
            ticket: tickets.find(entry => entry.subject === subject)?.ticket ?? "",
            commitment: identity.commitment.toString()
        })
        const identities = tickets.map(() => new Identity())
        for (const [index, identity] of identities.entries()) {
            if (await enroll("fixture-" + (index + 1), identity) !== "enrolled") throw new Error("enrollment failed")
        }
        const snapshot = await call("eligibility", "seal", issuerDb)
        await call("participation", "init", voterDb, { root: snapshot.root })
        return {
            issuerDb, voterDb, identities, snapshot, enroll, cleanup,
            submit: request => call("participation", "submit", voterDb, request)
        }
    } catch (error) {
        await cleanup()
        throw error
    }
}
