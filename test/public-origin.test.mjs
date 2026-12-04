import test from "node:test"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createServer, request } from "node:http"
import { createInterface } from "node:readline"
import { DatabaseSync } from "node:sqlite"
import { openSharedTrial } from "../src/shared-trial.mjs"
import { randomBytes, webcrypto } from "node:crypto"
import { starterCandidates } from "../practice/starter-candidates.mjs"

test("public origin uses synthetic seeds, a separate database and only shared board assets", { timeout: 30000 }, async t => {
    const root = await mkdtemp(join(tmpdir(), "ortakses-public-test-"))
    t.after(() => rm(root, { recursive: true, force: true }))
    const built = join(root, ".practice-site")
    await mkdir(join(built, "server"), { recursive: true })
    await mkdir(join(root, "scripts"))
    for (const name of ["serve-practice.mjs", "serve-shared-trial.mjs"]) {
        await copyFile(new URL("../scripts/" + name, import.meta.url), join(root, "scripts", name))
    }
    const boardModule = new URL("../src/shared-trial.mjs", import.meta.url)
    await writeFile(join(built, "server/shared-trial.mjs"), "export {openSharedTrial, reversibleSupport} from " + JSON.stringify(boardModule.href))
    const examples = starterCandidates()
    await writeFile(join(built, "candidates.json"), JSON.stringify(examples))
    await writeFile(join(built, "private-candidates.json"), "private fixture must never be parsed")
    for (const name of ["shared.js", "shared.html", "practice.css"]) {
        await copyFile(new URL("../practice/" + name, import.meta.url), join(built, name))
    }
    const historical = new DatabaseSync(join(root, "public-trial.sqlite"))
    const oldBoard = openSharedTrial(historical, examples)
    oldBoard.act("support", { boardId: oldBoard.boardId, proposal: "proposal-003", ticket: randomBytes(32).toString("hex") })
    assert.equal(oldBoard.catalog().find(item => item.id === "proposal-003").count, 1)
    historical.close()
    const privateDb = join(root, "board.sqlite")
    await writeFile(privateDb, "private database must never be opened")
    const hostname = "trial.example.org"
    let forwarded
    const collector = createServer(async (req, res) => {
        const chunks = []
        for await (const chunk of req) chunks.push(chunk)
        forwarded = { path: req.url, headers: req.headers, body: Buffer.concat(chunks).toString() }
        res.writeHead(200, { "Set-Cookie": "test=1", "Content-Type": "application/json" }).end('{"phase":"setup"}')
    })
    collector.listen(0, "127.0.0.1")
    await once(collector, "listening")
    t.after(() => collector.close())
    async function launch(...args) {
        const child = spawn(process.execPath, ["scripts/serve-practice.mjs", "--public-trial", ...args], {
            cwd: root, stdio: ["ignore", "pipe", "inherit"],
            env: { ...process.env, PRACTICE_PUBLIC_HOST: hostname, ORTAKSES_PUBLIC_PORT: "0", ORTAKSES_BALLOT_PORT: String(collector.address().port),
                ORTAKSES_PUBLIC_DATA_DIR: root, ORTAKSES_DATA_DIR: root }
        })
        const closed = once(child, "close")
        const stop = async () => { child.kill(); await closed }
        t.after(stop)
        const lines = createInterface({ input: child.stdout })
        const [line] = await Promise.race([once(lines, "line"), closed.then(() => { throw new Error("Origin stopped before listening") })])
        return { stop, port: Number(line.match(/127\.0\.0\.1:(\d+)/)[1]) }
    }
    let server = await launch()
    function visit(path, headers = {}, payload) {
        return new Promise((resolve, reject) => {
            const req = request({ host: "127.0.0.1", port: server.port, path, method: payload ? "POST" : "GET",
                headers: { Host: hostname, ...headers } }, res => {
                let body = ""
                res.setEncoding("utf8")
                res.on("data", chunk => { body += chunk })
                res.on("end", () => resolve({ status: res.statusCode, body, headers: res.headers }))
                res.on("error", reject)
            })
            req.on("error", reject)
            req.end(Buffer.isBuffer(payload) ? payload : payload && JSON.stringify(payload))
        })
    }
    assert.equal((await visit("/", { Host: "wrong.example.org" })).status, 421)
    const home = await visit("/")
    assert.match(home.body, /<html lang="tr">/)
    assert.match(home.body, /data-direct-support="off"/)
    assert.doesNotMatch(home.body, /selecting Support tells the server/)
    assert.match(home.body, /Bir talebi destekleyin ya da kendi talebinizi ekleyin/)
    assert.doesNotMatch(home.body, /Cloudflare|In the proposed union version|trustees|Set up and test a secret ballot/i)
    assert.match(home.headers["x-robots-tag"], /noindex/)
    for (const path of ["/practice.html", "/round.js", "/candidates.json", "/private-candidates.json", "/board.sqlite"]) {
        assert.equal((await visit(path)).status, 404, path)
    }
    assert.match(home.body, /href="\/secret-ballot\/"/)
    const round = await visit("/secret-ballot/api/round", { Cookie: "test=1", "CF-Connecting-IP": "192.0.2.1" })
    assert.equal(round.body, '{"phase":"setup"}')
    assert.equal(round.headers["set-cookie"], undefined)
    assert.equal(forwarded.headers.cookie, undefined)
    assert.equal(forwarded.headers["cf-connecting-ip"], undefined)
    assert.equal(forwarded.headers.host, hostname)
    assert.equal(forwarded.path, "/api/round")
    assert.equal((await visit("/secret-ballot/admin")).status, 404)
    assert.equal((await visit("/secret-ballot/api/ballot?choice=1")).status, 404)
    assert.equal((await visit("/secret-ballot/api/ballot", { Origin: "https://elsewhere.example" }, {})).status, 403)
    assert.equal((await visit("/secret-ballot/api/ballot", { Origin: "https://" + hostname, "Content-Type": "application/json" }, { fixture: 1 })).status, 200)
    assert.equal(forwarded.path, "/api/ballot")
    assert.equal(forwarded.body, '{"fixture":1}')
    const { boardId, catalog } = JSON.parse((await visit("/api/board")).body)
    assert.equal(catalog[0].titleTr, "Yemekhanede vejetaryen seçeneği sunulsun.")
    assert.ok(catalog.every(item => item.id !== "proposal-001"))
    assert.deepEqual(catalog.filter(item => item.stage === "candidate").map(item => item.id).sort(),
        examples.map(item => item.id).sort())
    assert.ok(catalog.every(item => !Object.hasOwn(item, "count")))
    const vote = { boardId, proposal: "proposal-003", ticket: randomBytes(32).toString("hex") }
    const headers = { "Content-Type": "application/json", Origin: "http://" + hostname }
    assert.equal((await visit("/api/support", headers, vote)).status, 410)
    headers.Origin = "https://" + hostname
    const candidate = await visit("/api/candidates", headers, { boardId, ticket: randomBytes(32).toString("hex"),
        draft: { title: "A fictional candidate", description: "", category: "other" } })
    assert.equal(JSON.parse(candidate.body).result, "created")
    assert.ok(JSON.parse(candidate.body).catalog.every(item => !Object.hasOwn(item, "count")))
    const votes = await Promise.all([visit("/api/support", headers, vote), visit("/api/support", headers, vote)])
    assert.deepEqual(votes.map(response => response.status), [410, 410])
    assert.ok(JSON.parse((await visit("/api/board")).body).catalog.every(item => !Object.hasOwn(item, "count")))
    assert.equal(await readFile(privateDb, "utf8"), "private database must never be opened")
    await server.stop()
    await mkdir(join(root, "concept"))
    for (const name of ["index.html", "board.js", "board.css"]) {
        await copyFile(new URL("../concept/" + name, import.meta.url), join(root, "concept", name))
    }
    server = await launch("--one-click")
    assert.match((await visit("/")).body, /data-direct-support="sealed"/)
    assert.match((await visit("/demo/")).body, /Bu panodaki sayılar örnektir/)
    assert.equal((await visit("/secret-ballot/api/round")).status, 404)
    const snapshot = async () => JSON.parse((await visit("/api/board")).body)
    const fresh = await snapshot()
    assert.notEqual(fresh.boardId, boardId)
    assert.ok(fresh.catalog.every(item => item.count === 0))
    const rights = fresh.catalog.find(item => item.id === "proposal-equal-worker-rights")
    assert.equal(rights.stage, "proposal")
    assert.equal(rights.category, "working-conditions")
    assert.equal(rights.titleTr, "Taşeron işçiler ile kadrolu işçilerin hakları eşitlensin.")
    const first = { boardId: fresh.boardId, proposal: fresh.catalog[0].id, ticket: vote.ticket }
    const binary = { Origin: "https://" + hostname, "Content-Type": "application/octet-stream" }
    async function ciphertext(jwk, input) {
        const key = await webcrypto.subtle.importKey("jwk", jwk, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"])
        return Buffer.from(await webcrypto.subtle.encrypt("RSA-OAEP", key, Buffer.from(JSON.stringify(input))))
    }
    const support = async (key, input) => JSON.parse((await visit("/api/support-sealed", binary, await ciphertext(key, input))).body).result
    assert.equal((await visit("/api/support", headers, first)).status, 410)
    assert.equal((await visit("/api/support-sealed", headers, first)).status, 415)
    assert.equal((await visit("/api/support-sealed", binary, Buffer.alloc(384))).status, 400)
    const rightsVote = { ...first, proposal: rights.id }
    assert.equal(await support(fresh.publicKey, rightsVote), "accepted")
    assert.equal(await support(fresh.publicKey, { ...rightsVote, intent: "withdraw", revision: 1 }), "withdrawn")
    const race = await Promise.all([support(fresh.publicKey, first), support(fresh.publicKey, first)])
    assert.deepEqual(race.sort(), ["accepted", "duplicate"])
    assert.equal(await support(fresh.publicKey, { ...first, proposal: "proposal-001" }), "invalid")
    assert.equal((await snapshot()).catalog[0].count, 1)
    await server.stop()
    server = await launch("--one-click")
    const restored = await snapshot()
    assert.equal(restored.boardId, fresh.boardId)
    assert.equal(restored.catalog[0].count, 1)
    assert.notEqual(restored.publicKey.n, fresh.publicKey.n)
    assert.equal(await support(fresh.publicKey, first), "invalid")
    assert.equal(await support(restored.publicKey, first), "duplicate")
    const withdraw = { ...first, intent: "withdraw", revision: 1 }
    const foreign = { ...withdraw, ticket: randomBytes(32).toString("hex") }
    assert.equal(await support(restored.publicKey, foreign), "withdrawn")
    assert.equal((await snapshot()).catalog[0].count, 1)
    assert.deepEqual(await Promise.all([support(restored.publicKey, withdraw), support(restored.publicKey, withdraw)]), ["withdrawn", "withdrawn"])
    assert.equal((await snapshot()).catalog[0].count, 0)
    assert.equal(await support(restored.publicKey, first), "changed")
    await server.stop()
    server = await launch("--one-click")
    const afterUndo = await snapshot()
    assert.equal(afterUndo.catalog[0].count, 0)
    const reapply = { ...first, intent: "support", revision: 2 }
    assert.equal(await support(afterUndo.publicKey, reapply), "accepted")
    assert.equal(await support(afterUndo.publicKey, withdraw), "changed")
    assert.equal((await snapshot()).catalog[0].count, 1)

    const candidateId = afterUndo.catalog.find(item => item.stage === "candidate").id
    const tenth = { ...first, proposal: candidateId }
    for (let i = 0; i < 9; i++) {
        assert.equal(await support(afterUndo.publicKey, { ...tenth, ticket: randomBytes(32).toString("hex") }), "accepted")
    }
    assert.equal(await support(afterUndo.publicKey, tenth), "accepted")
    assert.equal(await support(afterUndo.publicKey, { ...tenth, intent: "withdraw", revision: 1 }), "withdrawn")
    const promoted = (await snapshot()).catalog.find(item => item.id === candidateId)
    assert.equal(promoted.count, 9)
    assert.equal(promoted.stage, "proposal")

})
