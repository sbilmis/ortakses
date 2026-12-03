// The shared trial and isolated rehearsal share a host, but only the trial uses this database.
import { createServer, request as localRequest } from "node:http"
import { webcrypto } from "node:crypto"
import { mkdir, readFile, access } from "node:fs/promises"
import { join } from "node:path"
import { homedir } from "node:os"
import { DatabaseSync } from "node:sqlite"
import { openSharedTrial, reversibleSupport } from "../.practice-site/server/shared-trial.mjs"

const inContainer = process.argv.includes("--container")
const publicTrial = process.argv.includes("--public-trial")
const publicHost = process.env.PRACTICE_PUBLIC_HOST
if (publicTrial && !publicHost) throw new Error("Set PRACTICE_PUBLIC_HOST to the trial hostname")
const nativePort = publicTrial ? Number(process.env.ORTAKSES_PUBLIC_PORT || 0) : 0
if (!Number.isInteger(nativePort) || nativePort < 0 || nativePort > 65535) throw new Error("Invalid public origin port")
const directory = new URL("../.practice-site/", import.meta.url)
const files = {
    "shared.html": "text/html; charset=utf-8",
    "shared.js": "text/javascript; charset=utf-8",
    "practice.css": "text/css; charset=utf-8"
}
const rehearsalFiles = {
    "index.html": "text/html; charset=utf-8",
    "controls.js": "text/javascript; charset=utf-8",
    "round.js": "text/javascript; charset=utf-8",
    "round.js.LEGAL.txt": "text/plain; charset=utf-8",
    "sql-wasm-browser.wasm": "application/wasm",
    "semaphore-4.wasm": "application/wasm",
    "semaphore-4.zkey": "application/octet-stream"
}
const data = new Map()
if (!publicTrial) Object.assign(files, rehearsalFiles)
for (const [name, type] of Object.entries(files)) {
    data.set("/" + name, { type, bytes: await readFile(new URL(name, directory)) })
}
// Optional private preview fixture mounted by the operator outside source control.
let examples = await readFile(new URL("candidates.json", directory))
if (!publicTrial) {
    try { examples = await readFile(new URL("private-candidates.json", directory)) }
    catch (error) { if (error.code !== "ENOENT") throw error }
    data.set("/candidates.json", { type: "application/json; charset=utf-8", bytes: examples })
}
process.umask(0o077)
const storageRoot = join(homedir(), ".local", "share", "ortakses")
const dataDirectory = publicTrial
    ? process.env.ORTAKSES_PUBLIC_DATA_DIR || join(storageRoot, "public-trial")
    : process.env.ORTAKSES_DATA_DIR || join(storageRoot, "shared-trial")
await mkdir(dataDirectory, { recursive: true, mode: 0o700 })
let oneClick = publicTrial && process.argv.includes("--one-click")
if (publicTrial && !oneClick) {
    try { await access(join(dataDirectory, "one-click")); oneClick = true }
    catch (error) { if (error.code !== "ENOENT") throw error }
}
const keys = oneClick ? await webcrypto.subtle.generateKey({ name: "RSA-OAEP", hash: "SHA-256",
    modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) }, false, ["encrypt", "decrypt"]) : null
const publicKey = keys ? await webcrypto.subtle.exportKey("jwk", keys.publicKey) : null
const html = data.get("/shared.html")
const hiddenSection = publicTrial ? "private-support" : "public-board"
const modeBlock = new RegExp("<!-- " + hiddenSection + " -->[\\s\\S]*?<!-- /" + hiddenSection + " -->", "g")
html.bytes = Buffer.from(html.bytes.toString("utf8").replace(modeBlock, "").replace(
    'data-direct-support="off"', oneClick ? 'data-direct-support="sealed"' : publicTrial ? 'data-direct-support="off"' : 'data-direct-support="on"'
))
const hiddenVoting = oneClick ? "round-only" : "one-click"
html.bytes = Buffer.from(html.bytes.toString().replace(new RegExp("<!-- " + hiddenVoting + " -->[\\s\\S]*?<!-- /" + hiddenVoting + " -->", "g"), ""))
if (oneClick) {
    for (const [name, type] of [["index.html", "text/html"], ["board.js", "text/javascript"], ["board.css", "text/css"]]) {
        const bytes = await readFile(new URL("../concept/" + name, import.meta.url))
        data.set("/demo/" + (name === "index.html" ? "" : name), { type: type + "; charset=utf-8", bytes })
    }
}
// Operators enable the collector by pinning its loopback port outside the public asset tree.
let ballotPort = 0
if (publicTrial && !oneClick) {
    let portText = process.env.ORTAKSES_BALLOT_PORT
    if (!portText) {
        try { portText = (await readFile(join(dataDirectory, "ballot-port"), "utf8")).trim() }
        catch (error) { if (error.code !== "ENOENT") throw error }
    }
    if (portText) {
        ballotPort = Number(portText)
        if (!Number.isInteger(ballotPort) || ballotPort < 1 || ballotPort > 65535) throw new Error("Invalid ballot port")
    }
}
if (!ballotPort) html.bytes = Buffer.from(html.bytes.toString("utf8").replace(/<!-- ballot-link -->[\s\S]*?<!-- \/ballot-link -->/g, ""))
const db = new DatabaseSync(join(dataDirectory, oneClick ? "one-click.sqlite" : publicTrial ? "public-trial.sqlite" : "board.sqlite"))
const board = openSharedTrial(db, JSON.parse(examples.toString("utf8")))
const changeSupport = oneClick ? reversibleSupport(db, board.boardId) : null
const sweep = setInterval(() => {
    try { board.sweep() }
    catch { process.stderr.write("Board maintenance deferred.\n") }
}, 60000)
sweep.unref()

function json(response, code, value) {
    response.writeHead(code, { "Content-Type": "application/json; charset=utf-8" })
    response.end(JSON.stringify(value))
}

function boardSnapshot() {
    const catalog = board.catalog({ publicTrial })
    if (publicTrial && !oneClick) {
        for (const item of catalog) delete item.count
    }
    return { boardId: board.boardId, catalog, ...(oneClick ? { publicKey } : {}) }
}

async function handleBoard(request, response) {
    if (request.url === "/api/board" && request.method === "GET") {
        return json(response, 200, boardSnapshot())
    }
    const sealed = oneClick && request.url === "/api/support-sealed"
    if (request.method !== "POST" || (!sealed && !["/api/support", "/api/candidates"].includes(request.url))) {
        return json(response, 405, { result: "invalid" })
    }
    if (publicTrial && request.url === "/api/support") return json(response, 410, { result: "voting-closed" })
    const host = request.headers.host
    const origins = publicTrial ? ["https://" + publicHost] : ["https://" + host, "http://" + host]
    if (!origins.includes(request.headers.origin)) return json(response, 403, { result: "invalid" })
    if (request.headers["content-type"]?.split(";")[0] !== (sealed ? "application/octet-stream" : "application/json")) return json(response, 415, { result: "invalid" })
    const chunks = []
    let size = 0
    for await (const chunk of request) {
        size += chunk.length
        if (size > (sealed ? 384 : 8192)) return json(response, 413, { result: "invalid" })
        chunks.push(chunk)
    }
    let input
    try {
        let body = Buffer.concat(chunks)
        if (sealed) {
            if (body.length !== 384) return json(response, 400, { result: "invalid" })
            body = Buffer.from(await webcrypto.subtle.decrypt("RSA-OAEP", keys.privateKey, body))
        }
        input = JSON.parse(body.toString("utf8"))
    }
    catch { return json(response, 400, { result: "invalid" }) }
    if (sealed) {
        const receipt = changeSupport(input)
        return json(response, receipt.result === "invalid" ? 400 : 200, receipt)
    }
    const result = board.act(request.url === "/api/support" ? "support" : "publish", input, { publicTrial })
    return json(response, result === "invalid" ? 400 : 200, { result, ...boardSnapshot() })
}

const boothPrefix = "/secret-ballot"
const boothReads = new Set(["/", "/ballot.js", "/ballot.css", "/api/round", "/round.bel"])
async function handleBooth(request, response) {
    const path = request.url.slice(boothPrefix.length)
    const post = request.method === "POST"
    if (!(post ? path === "/api/ballot" : request.method === "GET" && boothReads.has(path))) {
        return response.writeHead(404).end()
    }
    const headers = { Host: publicHost }
    let body
    if (post) {
        if (request.headers.origin !== "https://" + publicHost) return response.writeHead(403).end()
        if (request.headers["content-type"]?.split(";")[0] !== "application/json") return response.writeHead(415).end()
        const chunks = []
        let size = 0
        for await (const chunk of request) {
            size += chunk.length
            if (size > 2 * 1024 * 1024) return response.writeHead(413).end()
            chunks.push(chunk)
        }
        body = Buffer.concat(chunks)
        Object.assign(headers, { Origin: "https://" + publicHost, "Content-Type": "application/json", "Content-Length": size })
    }
    const upstream = localRequest({ hostname: "127.0.0.1", port: ballotPort, method: request.method, path, headers }, reply => {
        response.writeHead(reply.statusCode, { "Content-Type": reply.headers["content-type"] || "application/octet-stream" })
        reply.on("error", () => response.destroy())
        reply.pipe(response)
    })
    response.on("close", () => upstream.destroy())
    upstream.setTimeout(95000, () => upstream.destroy())
    upstream.on("error", () => { if (!response.headersSent) response.writeHead(503).end() })
    upstream.end(body)
}

const csp = [
    "default-src 'none'", publicTrial ? "script-src 'self'" : "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self'",
    publicTrial ? "worker-src 'none'" : "worker-src 'self' blob:", "connect-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"
].join("; ")
const hosts = new Set()
if (publicHost) hosts.add(publicHost)
const server = createServer((request, response) => {
    response.setHeader("Cache-Control", "no-store")
    response.setHeader("Content-Security-Policy", csp)
    response.setHeader("X-Content-Type-Options", "nosniff")
    response.setHeader("Referrer-Policy", "no-referrer")
    response.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive")
    if (!hosts.has(request.headers.host)) {
        response.writeHead(421).end()
        return
    }
    if (oneClick && request.url === "/demo") return response.writeHead(302, { Location: "/demo/" }).end()
    if (ballotPort && request.url?.startsWith(boothPrefix + "/")) {
        handleBooth(request, response).catch(() => { if (!response.headersSent) response.writeHead(503).end() })
        return
    }
    if (request.url?.startsWith("/api/")) {
        handleBoard(request, response).catch(() => { if (!response.headersSent) json(response, 503, { result: "unavailable" }) })
        return
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
        response.writeHead(405, { Allow: "GET, HEAD" }).end()
        return
    }
    const path = ["/", "/index.html"].includes(request.url) ? "/shared.html"
        : request.url === "/practice.html" ? "/index.html" : request.url
    const asset = data.get(path)
    if (!asset) {
        response.writeHead(404).end()
        return
    }
    response.writeHead(200, { "Content-Type": asset.type, "Content-Length": asset.bytes.length })
    response.end(request.method === "HEAD" ? undefined : asset.bytes)
})
// Compose publishes this container listener only on the Docker host's loopback.
const address = inContainer ? "0.0.0.0" : "127.0.0.1"
server.listen(inContainer ? 8080 : nativePort, address, () => {
    const { port } = server.address()
    const localPort = inContainer ? process.env.PRACTICE_LOOPBACK_PORT || port : port
    for (const host of publicTrial ? [] : ["127.0.0.1", "localhost"]) {
        hosts.add(host + ":" + localPort)
        if (Number(localPort) === 80) hosts.add(host)
    }
    console.log("OrtakSes practice listening at http://" + address + ":" + port)
})
