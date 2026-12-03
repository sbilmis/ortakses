import { nextMonth, promotionThreshold, withActiveBoard } from "./candidates.mjs"
import { proposalId, starterProposals } from "./protocol.mjs"

// All callers validate or authorize the action before entering the write transaction.
export function recordCandidate(db, draft, spend, clock) {
    const id = proposalId(draft)
    return withActiveBoard(db, clock, day => {
        if (db.prepare("SELECT proposal FROM candidate_removals WHERE proposal = ?").get(id)) return "closed"
        if (db.prepare("SELECT id FROM member_proposals WHERE id = ?").get(id)) return "exists"
        const spent = db.prepare("INSERT INTO publication_spends VALUES (?) ON CONFLICT DO NOTHING").run(spend)
        if (!spent.changes) return "limit"
        db.prepare("INSERT INTO member_proposals (id, title, description, category, expires_on) VALUES (?, ?, ?, ?, ?)")
            .run(id, draft.title, draft.description, draft.category, nextMonth(day))
        return "created"
    })
}

export function readCatalog(db, starters = starterProposals) {
    const seeds = starters.map(item => ({ ...item, description: "", expiresOn: null }))
    const items = db.prepare("SELECT id, title, description, category, expires_on AS expiresOn FROM member_proposals ORDER BY id").all()
    const counts = new Map(db.prepare("SELECT proposal, count(*) AS n FROM supports GROUP BY proposal").all().map(row => [row.proposal, row.n]))
    return seeds.concat(items).map(item => ({ ...item, stage: item.expiresOn ? "candidate" : "proposal", count: counts.get(item.id) ?? 0 }))
}

export function recordSupport(db, proposal, spend, clock, starters = starterProposals) {
    return withActiveBoard(db, clock, () => addSupport(db, proposal, spend, starters))
}

// The caller holds the active-board write transaction.
export function addSupport(db, proposal, spend, starters) {
    // A moderator, expiration, or another support can win while the proof is being verified.
    const seeded = starters.some(item => item.id === proposal)
    const row = !seeded && db.prepare("SELECT expires_on FROM member_proposals WHERE id = ?").get(proposal)
    if (!seeded && !row) return "invalid"
    const result = db.prepare("INSERT INTO supports VALUES (?, ?) ON CONFLICT(proposal, nullifier) DO NOTHING")
        .run(proposal, spend)
    if (!result.changes) return "duplicate"
    if (row?.expires_on) {
        db.prepare(`
            UPDATE member_proposals SET expires_on = NULL WHERE id = ?
            AND (SELECT count(*) FROM supports WHERE proposal = ?) >= ?
        `).run(proposal, proposal, promotionThreshold)
    }
    return "accepted"
}
