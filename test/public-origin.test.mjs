import test from "node:test"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { request } from "node:http"
import { createInterface } from "node:readline"
import { randomBytes } from "node:crypto"
import { starterCandidates } from "../practice/starter-candidates.mjs"

test("public origin uses synthetic seeds, a separate database and only shared board assets", { timeout: 15000 }, async t => {
    const root = await mkdtemp(join(tmpdir(), "ortakses-public-test-"))
    t.after(() => rm(root, { recursive: true, force: true }))
    const built = join(root, ".practice-site")
    await mkdir(join(built, "server"), { recursive: true })
    await mkdir(join(root, "scripts"))
    await copyFile(new URL("../scripts/serve-practice.mjs", import.meta.url), join(root, "scripts/serve-practice.mjs"))
    const boardModule = new URL("../src/shared-trial.mjs", import.meta.url)
    await writeFile(join(built, "server/shared-trial.mjs"), "export {openSharedTrial} from " + JSON.stringify(boardModule.href))
    const examples = starterCandidates()
    await writeFile(join(built, "candidates.json"), JSON.stringify(examples))
    await writeFile(join(built, "private-candidates.json"), "private fixture must never be parsed")
    for (const name of ["shared.js", "shared.html", "practice.css"]) {
        await copyFile(new URL("../practice/" + name, import.meta.url), join(built, name))
    }
    const privateDb = join(root, "board.sqlite")
    await writeFile(privateDb, "private database must never be opened")
    const hostname = "trial.example.org"
    const child = spawn(process.execPath, ["scripts/serve-practice.mjs", "--public-trial"], {
        cwd: root, stdio: ["ignore", "pipe", "inherit"],
        env: { ...process.env, PRACTICE_PUBLIC_HOST: hostname, ORTAKSES_PUBLIC_PORT: "0",
            ORTAKSES_PUBLIC_DATA_DIR: root, ORTAKSES_DATA_DIR: root }
    })
    const closed = once(child, "close")
    t.after(async () => { child.kill(); await closed })
    const lines = createInterface({ input: child.stdout })
    const [line] = await Promise.race([once(lines, "line"), closed.then(() => { throw new Error("Origin stopped before listening") })])
    const port = Number(line.match(/127\.0\.0\.1:(\d+)/)[1])
    function visit(path, headers = {}, payload) {
        return new Promise((resolve, reject) => {
            const req = request({ host: "127.0.0.1", port, path, method: payload ? "POST" : "GET",
                headers: { Host: hostname, ...headers } }, res => {
                let body = ""
                res.setEncoding("utf8")
                res.on("data", chunk => { body += chunk })
                res.on("end", () => resolve({ status: res.statusCode, body, headers: res.headers }))
                res.on("error", reject)
            })
            req.on("error", reject)
            req.end(payload && JSON.stringify(payload))
        })
    }
    assert.equal((await visit("/", { Host: "wrong.example.org" })).status, 421)
    const home = await visit("/")
    assert.match(home.body, /<html lang="tr">/)
    assert.match(home.body, /data-direct-support="off"/)
    assert.doesNotMatch(home.body, /selecting Support tells the server/)
    assert.match(home.body, /This page sends no voting choices/)
    assert.match(home.headers["x-robots-tag"], /noindex/)
    for (const path of ["/practice.html", "/round.js", "/candidates.json", "/private-candidates.json", "/board.sqlite"]) {
        assert.equal((await visit(path)).status, 404, path)
    }
    const { boardId, catalog } = JSON.parse((await visit("/api/board")).body)
    assert.deepEqual(catalog.filter(item => item.stage === "candidate").map(item => item.id).sort(),
        examples.map(item => item.id).sort())
    assert.ok(catalog.every(item => item.count === 0))
    const vote = { boardId, proposal: "proposal-003", ticket: randomBytes(32).toString("hex") }
    const headers = { "Content-Type": "application/json", Origin: "http://" + hostname }
    assert.equal((await visit("/api/support", headers, vote)).status, 410)
    headers.Origin = "https://" + hostname
    const votes = await Promise.all([visit("/api/support", headers, vote), visit("/api/support", headers, vote)])
    assert.deepEqual(votes.map(response => response.status), [410, 410])
    assert.ok(JSON.parse((await visit("/api/board")).body).catalog.every(item => item.count === 0))
    assert.equal(await readFile(privateDb, "utf8"), "private database must never be opened")
})
