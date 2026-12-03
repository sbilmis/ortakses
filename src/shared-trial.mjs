import { randomUUID } from "node:crypto"
import { installBoard, nextMonth, withActiveBoard } from "./candidates.mjs"
import { readCatalog, recordCandidate, recordSupport } from "./board-store.mjs"
import { proposalId, starterProposals, validDraft } from "./protocol.mjs"
import { hasKeys } from "./fields.mjs"
import { transaction } from "./transaction.mjs"

const publicStarters = [
    { id: "proposal-vegetarian-meal", title: "Offer a vegetarian option in the cafeteria.",
        titleTr: "Yemekhanede vejetaryen seçeneği sunulsun.", category: "welfare" },
    ...starterProposals.filter(item => item.id !== "proposal-001")
]

export function openSharedTrial(db, examples, clock = () => new Date()) {
    db.exec("PRAGMA busy_timeout = 5000")
    transaction(db, () => {
        if (db.prepare("SELECT name FROM sqlite_schema WHERE name='shared_trial'").get()) {
            if (db.prepare("PRAGMA user_version").get().user_version !== 2) throw new Error("Unsupported trial schema")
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
