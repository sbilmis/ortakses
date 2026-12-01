import test from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { randomBytes } from "node:crypto"
import { openSharedTrial } from "../src/shared-trial.mjs"
import { starterCandidates } from "../practice/starter-candidates.mjs"
import { moderation } from "../src/candidates.mjs"

const key = () => randomBytes(32).toString("hex")
test("two trial visitors share counts, and a restart preserves the board, spent keys and candidate stages", t => {
    const directory = mkdtempSync(join(tmpdir(), "ortakses-trial-"))
    const file = join(directory, "board.sqlite")
    const examples = starterCandidates()
    let today = "2027-01-16"
    const clock = () => new Date(today + "T12:00:00Z")
    let db = new DatabaseSync(file)
    t.after(() => { db.close(); rmSync(directory, { recursive: true, force: true }) })
    let board = openSharedTrial(db, examples, clock)
    const boardId = board.boardId, proposal = examples[0].id
    const first = { boardId, proposal, ticket: key() }
    assert.equal(board.act("support", first), "accepted")
    assert.equal(board.act("support", first), "duplicate")
    assert.equal(board.act("support", { ...first, ticket: key() }), "accepted")
    const peer = new DatabaseSync(file)
    try {
        const reader = openSharedTrial(peer, examples, clock)
        assert.equal(reader.catalog().find(row => row.id === proposal).count, 2)
        assert.equal(JSON.stringify(reader.catalog()).includes(first.ticket), false)
    } finally { peer.close() }
    db.close()
    db = new DatabaseSync(file)
    board = openSharedTrial(db, examples, clock)
    assert.equal(board.boardId, boardId)
    assert.equal(board.act("support", first), "duplicate")
    for (let i = 2; i < 11; i++) assert.equal(board.act("support", { ...first, ticket: key() }), "accepted")
    assert.equal(board.catalog().find(row => row.id === proposal).stage, "proposal")
    const draft = { title: "Shared fixture request", category: "other", description: "" }
    const publication = { boardId, draft, ticket: key() }
    assert.equal(board.act("publish", publication), "created")
    assert.equal(board.act("publish", publication), "exists")
    assert.equal(board.act("publish", { ...publication, draft: { ...draft, title: "Another request" } }), "limit")
    const candidate = board.catalog().find(row => row.title === draft.title)
    assert.equal(moderation(db, "remove", { proposal: candidate.id, reason: "spam" }, clock), "removed")
    today = "2027-03-01"
    assert.equal(board.sweep(), 1)
    assert.equal(openSharedTrial(db, examples, clock).catalog().filter(row => row.stage === "candidate").length, 0)
    assert.equal(board.act("support", { ...first, boardId: "different-board" }), "invalid")
    assert.equal(board.act("support", { ...first, email: "extra" }), "invalid")
})
test("open trial refuses a database belonging to a different service", () => {
    const db = new DatabaseSync(":memory:")
    try {
        db.exec("CREATE TABLE cohort (root TEXT)")
        assert.throws(() => openSharedTrial(db, []), /dedicated trial/)
        assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_schema").get().n, 1)
    } finally { db.close() }
})
