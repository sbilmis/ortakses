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
    for (let i = 2; i < 10; i++) assert.equal(board.act("support", { ...first, ticket: key() }), "accepted")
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

test("upgrading a board promotes open candidates at ten and respects the existing deadline", t => {
    const db = new DatabaseSync(":memory:")
    t.after(() => db.close())
    const clock = () => new Date("2027-02-01T12:00:00Z")
    const { boardId } = openSharedTrial(db, [], clock)
    db.exec("PRAGMA user_version = 2")
    const candidate = db.prepare("INSERT INTO member_proposals VALUES (?, ?, '', 'other', ?)")
    const support = db.prepare("INSERT INTO supports VALUES (?, ?)")
    for (const [id, deadline, count] of [["qualified", "2027-02-01", 10], ["pending", "2027-02-02", 9], ["expired", "2027-01-31", 10]]) {
        candidate.run(id, id, deadline)
        for (let i = 0; i < count; i++) support.run(id, key())
    }
    for (let restart = 0; restart < 2; restart++) {
        const board = openSharedTrial(db, [], clock)
        assert.equal(board.boardId, boardId)
        const rows = board.catalog()
        const qualified = rows.find(item => item.id === "qualified")
        assert.equal(qualified.stage, "proposal")
        assert.equal(qualified.count, 10)
        const pending = rows.find(item => item.id === "pending")
        assert.equal(pending.stage, "candidate")
        assert.equal(pending.count, 9)
        assert.ok(!rows.some(item => item.id === "expired"))
    }
})
