import { readFile } from "node:fs/promises"
import { createServer } from "node:http"

const host = process.env.PRACTICE_PUBLIC_HOST
if (!host) throw new Error("Set PRACTICE_PUBLIC_HOST to the concept hostname")
const port = Number(process.env.ORTAKSES_PUBLIC_PORT || 0)
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("Invalid concept origin port")
const files = new Map()
for (const [name, type] of [["index.html", "text/html"], ["board.css", "text/css"], ["board.js", "text/javascript"]]) {
    const body = await readFile(new URL("../concept/" + name, import.meta.url))
    files.set("/" + name, { body, type })
}
const server = createServer((req, res) => {
    res.setHeader("Cache-Control", "no-store")
    res.setHeader("Referrer-Policy", "no-referrer")
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive")
    res.setHeader("X-Content-Type-Options", "nosniff")
    res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'none'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'")
    if (req.headers.host !== host) return res.writeHead(421).end()
    if (req.url.startsWith("/api/") || req.url.startsWith("/secret-ballot/")) {
        if (req.url === "/secret-ballot/" && ["GET", "HEAD"].includes(req.method)) return res.writeHead(303, { Location: "/" }).end()
        return res.writeHead(410).end()
    }
    if (!["GET", "HEAD"].includes(req.method)) return res.writeHead(405, { Allow: "GET, HEAD" }).end()
    const file = files.get(req.url === "/" ? "/index.html" : req.url)
    if (!file) return res.writeHead(404).end()
    res.writeHead(200, { "Content-Type": file.type + "; charset=utf-8", "Content-Length": file.body.length })
    res.end(req.method === "HEAD" ? undefined : file.body)
})
server.listen(port, "127.0.0.1", () => {
    console.log("OrtakSes concept listening at http://127.0.0.1:" + server.address().port)
})
