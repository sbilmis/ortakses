import { createHash, randomUUID } from "node:crypto"
import { installBoard, nextMonth, withActiveBoard } from "./candidates.mjs"
import { addSupport, readCatalog, recordCandidate, recordSupport } from "./board-store.mjs"
import { proposalId, starterProposals, validDraft } from "./protocol.mjs"
import { hasKeys } from "./fields.mjs"
import { transaction } from "./transaction.mjs"

const publicStarters = [
    { id: "proposal-vegetarian-meal", title: "Offer a vegetarian option in the cafeteria.",
        titleTr: "Yemekhanede vejetaryen seçeneği sunulsun.", category: "welfare" },
    ...starterProposals.filter(item => item.id !== "proposal-001"),
    { id: "proposal-equal-worker-rights", title: "Give subcontracted workers the same rights as permanent employees.",
        titleTr: "Taşeron işçiler ile kadrolu işçilerin hakları eşitlensin.", category: "working-conditions" }
]

export function openSharedTrial(db, examples, clock = () => new Date()) {
    db.exec("PRAGMA busy_timeout = 5000")
    transaction(db, () => {
        if (db.prepare("SELECT name FROM sqlite_schema WHERE name='shared_trial'").get()) {
            const version = db.prepare("PRAGMA user_version").get().user_version
            if (version !== 2 && version !== 3) throw new Error("Unsupported trial schema")
            installBoard(db, version, clock)
            return
        }
        if (db.prepare("SELECT name FROM sqlite_schema LIMIT 1").get()) throw new Error("Expected a dedicated trial database")
        db.exec(`
            CREATE TABLE shared_trial (singleton INTEGER PRIMARY KEY CHECK(singleton=1), board_id TEXT NOT NULL) STRICT;
            CREATE TABLE supports (proposal TEXT NOT NULL, nullifier TEXT NOT NULL, PRIMARY KEY(proposal, nullifier)) STRICT, WITHOUT ROWID;
        `)
        installBoard(db, 0)
        db.prepare("INSERT INTO shared_trial VALUES (1, ?)").run(randomUUID())
        const insert = db.prepare("INSERT INTO member_proposals (id, title, description, category, expires_on) VALUES (?, ?, ?, ?, ?)")
        const deadline = nextMonth(clock().toISOString().slice(0, 10))
        for (const { id, draft } of examples) {
            if (!validDraft(draft) || proposalId(draft) !== id) throw new Error("Invalid starter candidate")
            insert.run(id, draft.title, draft.description, draft.category, deadline)
        }
    })
    const { board_id: boardId } = db.prepare("SELECT board_id FROM shared_trial WHERE singleton=1").get()
    const translations = new Map(examples.map(example => [example.id, example.titleTr]))
    return {
        boardId,
        sweep() { return withActiveBoard(db, clock, (_day, count) => count) },
        act(action, input, { publicTrial = false } = {}) {
            const field = action === "support" ? "proposal" : "draft"
            if (!hasKeys(input, ["boardId", "ticket", field]) || input.boardId !== boardId
                || typeof input.ticket !== "string" || !/^[0-9a-f]{64}$/.test(input.ticket)) return "invalid"
            if (action === "support" && typeof input.proposal === "string") return recordSupport(db, input.proposal, input.ticket, clock, publicTrial ? publicStarters : starterProposals)
            if (action === "publish" && validDraft(input.draft)) return recordCandidate(db, input.draft, input.ticket, clock)
            return "invalid"
        },
        catalog({ publicTrial = false } = {}) {
            return withActiveBoard(db, clock, () => readCatalog(db, publicTrial ? publicStarters : starterProposals).map(item => ({
                ...item, ...(translations.has(item.id) ? { titleTr: translations.get(item.id) } : {})
            })))
        }
    }
}

// Install only on the one-click board. Existing active tickets begin at revision 1.
export function reversibleSupport(db, boardId, clock = () => new Date()) {
    db.exec("CREATE TABLE IF NOT EXISTS support_revisions (digest TEXT PRIMARY KEY, revision INTEGER NOT NULL CHECK(revision >= 2)) STRICT, WITHOUT ROWID")
    return input => {
        const fields = ["boardId", "proposal", "ticket"]
        const legacy = hasKeys(input, fields)
        if ((!legacy && !hasKeys(input, [...fields, "intent", "revision"])) || input.boardId !== boardId
            || typeof input.proposal !== "string" || typeof input.ticket !== "string" || !/^[0-9a-f]{64}$/.test(input.ticket)) return { result: "invalid" }
        const { proposal, ticket, intent = "support", revision = 0 } = input
        if (!["support", "withdraw"].includes(intent) || !Number.isSafeInteger(revision) || revision < 0) return { result: "invalid" }
        const digest = createHash("sha256").update(JSON.stringify([proposal, ticket])).digest("hex")
        return withActiveBoard(db, clock, () => {
            const supported = Boolean(db.prepare("SELECT 1 FROM supports WHERE proposal=? AND nullifier=?").get(proposal, ticket))
            const current = db.prepare("SELECT revision FROM support_revisions WHERE digest=?").get(digest)?.revision ?? Number(supported)
            if (supported === (intent === "support")) return { result: supported ? "duplicate" : "withdrawn", revision: current }
            if (current !== revision) return { result: "changed", revision: current }
            if (intent === "support") {
                const result = addSupport(db, proposal, ticket, publicStarters)
                if (result !== "accepted") return { result }
            } else {
                db.prepare("DELETE FROM supports WHERE proposal=? AND nullifier=?").run(proposal, ticket)
            }
            const next = current + 1
            if (next >= 2) db.prepare("INSERT INTO support_revisions VALUES (?,?) ON CONFLICT(digest) DO UPDATE SET revision=excluded.revision").run(digest, next)
            return { result: supported ? "withdrawn" : "accepted", revision: next }
        })
    }
}
