import { verifyProof } from "@semaphore-protocol/proof"
import { transaction } from "./transaction.mjs"
import { hasKeys, isField } from "./fields.mjs"
import { matchesPolicy, proposalId, proposals, publicationInputs, supportInputs, validDraft } from "./protocol.mjs"
import { installBoard, upgradeBoard, withActiveBoard } from "./candidates.mjs"
import { readCatalog, recordCandidate, recordSupport } from "./board-store.mjs"

async function authorized(proof, root, expected) {
    if (!matchesPolicy(proof, root, expected)) return false
    try {
        return await verifyProof(proof)
    } catch {
        return false
    }
}

async function publish(db, root, input, clock) {
    if (!hasKeys(input, ["draft", "proof"]) || !validDraft(input.draft)) return "invalid"
    const { draft, proof } = input
    if (!await authorized(proof, root, publicationInputs(draft))) return "invalid"
    return recordCandidate(db, draft, proof.nullifier, clock)
}

export async function participation(db, command, input, clock = () => new Date()) {
    // Operator-only first initialization. A second init fails and rolls back.
    if (command === "init" && hasKeys(input, ["root"]) && isField(input.root) && input.root !== "0") {
        return transaction(db, () => {
            db.exec(`
                CREATE TABLE cohort (
                    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
                    root TEXT NOT NULL
                ) STRICT, WITHOUT ROWID;
                CREATE TABLE supports (
                    proposal TEXT NOT NULL,
                    nullifier TEXT NOT NULL,
                    PRIMARY KEY (proposal, nullifier)
                ) STRICT, WITHOUT ROWID;
            `)
            db.prepare("INSERT INTO cohort VALUES (1, ?)").run(input.root)
            installBoard(db, 0)
            return "ready"
        })
    }
    if (!["list", "decisions", "publish", "submit"].includes(command)) return "invalid"
    const { root } = db.prepare("SELECT root FROM cohort WHERE singleton = 1").get()
    upgradeBoard(db, clock)
    if (command === "publish") return publish(db, root, input, clock)
    if (command === "list" || command === "decisions") {
        if (!hasKeys(input, [])) return "invalid"
        return withActiveBoard(db, clock, () => {
            if (command === "decisions") return db.prepare("SELECT proposal, reason, day FROM candidate_removals ORDER BY day, proposal").all()
            return readCatalog(db)
        })
    }
    if (!hasKeys(input, ["proposal", "proof"]) || typeof input.proposal !== "string") return "invalid"
    const { proposal, proof } = input
    let draft
    if (!Object.hasOwn(proposals, proposal)) {
        draft = db.prepare("SELECT title, description, category FROM member_proposals WHERE id = ?").get(proposal)
        if (!validDraft(draft) || proposalId(draft) !== proposal) return "invalid"
    }
    if (!await authorized(proof, root, supportInputs(proposal, draft))) return "invalid"
    return recordSupport(db, proposal, proof.nullifier, clock)
}
