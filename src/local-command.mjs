// One request per process over stdin. Database selection and command are trusted
// local operator inputs. Publication and support use separate anonymous request bodies.
import { DatabaseSync } from "node:sqlite"

export async function runLocalCommand(handler) {
    process.umask(0o077)
    let db
    try {
        const [command, database] = process.argv.slice(2)
        if (!database) throw new Error("missing database")
        let size = 0
        const parts = []
        for await (const part of process.stdin) {
            size += part.length
            if (size > 8192) throw new Error("oversized input")
            parts.push(part)
        }
        const request = JSON.parse(Buffer.concat(parts).toString("utf8"))
        db = new DatabaseSync(database)
        db.exec("PRAGMA busy_timeout = 10000")
        const result = await handler(db, command, request)
        process.stdout.write(JSON.stringify(result) + "\n")
    } catch {
        process.stderr.write("Local command failed. Check setup and command inputs.\n")
        process.exitCode = 1
    } finally {
        db?.close()
        // snarkjs caches ffjavascript worker threads for the lifetime of its host.
        await globalThis.curve_bn128?.terminate()
    }
}
