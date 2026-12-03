import test from "node:test"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises"
import { request } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createInterface } from "node:readline"

test("the concept serves only local assets with both live APIs disabled", { timeout: 10000 }, async t => {
    const dir = await mkdtemp(join(tmpdir(), "ortakses-concept-"))
    t.after(() => rm(dir, { recursive: true, force: true }))
    await writeFile(join(dir, "concept-only"), "")
    const child = spawn(process.execPath, ["scripts/serve-practice.mjs", "--public-trial"], {
        env: { ...process.env, PRACTICE_PUBLIC_HOST: "demo.example", ORTAKSES_PUBLIC_PORT: "0", ORTAKSES_PUBLIC_DATA_DIR: dir },
        stdio: ["ignore", "pipe", "inherit"]
    })
    const closed = once(child, "close")
    t.after(async () => { child.kill(); await closed })
    const lines = createInterface({ input: child.stdout })
    const [line] = await Promise.race([once(lines, "line"), closed.then(() => { throw new Error("Origin exited") })])
    const port = Number(new URL(line.split(" ").at(-1)).port)
    const visit = (path, method = "GET", host = "demo.example") => new Promise((resolve, reject) => {
        const req = request({ hostname: "127.0.0.1", port, path, method, headers: { Host: host } }, res => {
            let body = ""
            res.setEncoding("utf8").on("data", chunk => { body += chunk })
            res.on("end", () => resolve({ code: res.statusCode, body, headers: res.headers }))
        })
        req.on("error", reject)
        req.end()
    })
    const home = await visit("/")
    assert.equal(home.code, 200)
    assert.match(home.body, /Bu panodaki sayılar örnektir/)
    assert.match(home.headers["content-security-policy"], /connect-src 'none'/)
    assert.equal((await visit("/board.js")).code, 200)
    assert.equal((await visit("/board.css")).code, 200)
    assert.equal((await visit("/secret-ballot/")).headers.location, "/")
    for (const path of ["/api/support", "/api/candidates", "/secret-ballot/api/ballot"]) {
        assert.equal((await visit(path, "POST")).code, 410)
    }
    assert.equal((await visit("/api/board")).code, 410)
    assert.equal((await visit("/round.bel")).code, 404)
    assert.equal((await visit("/", "GET", "wrong.example")).code, 421)
    assert.deepEqual(await readdir(dir), ["concept-only"])
})
