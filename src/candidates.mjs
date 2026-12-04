import { hasKeys } from "./fields.mjs"
import { transaction } from "./transaction.mjs"

export const promotionThreshold = 10
const systemClock = () => new Date()

// Clamp a UTC calendar date such as January 31 to the end of the next month.
export function nextMonth(day) {
    const date = new Date(day + "T00:00:00Z")
    const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 2, 0))
    last.setUTCDate(Math.min(date.getUTCDate(), last.getUTCDate()))
    return last.toISOString().slice(0, 10)
}

export function upgradeBoard(db, clock) {
    const version = () => db.prepare("PRAGMA user_version").get().user_version
    if (version() === 3) return
    transaction(db, () => installBoard(db, version(), clock))
}

// Also called within the first provisioning transaction.
export function installBoard(db, version, clock = systemClock) {
    if (version === 3) return
    if (version === 2) {
        // Apply the lower threshold to still-open candidates before the first read or withdrawal.
        const day = clock().toISOString().slice(0, 10)
        db.prepare(`
            UPDATE member_proposals SET expires_on = NULL WHERE expires_on >= ?
            AND (SELECT count(*) FROM supports WHERE proposal = member_proposals.id) >= ?
        `).run(day, promotionThreshold)
        db.exec("PRAGMA user_version = 3")
        return
    }
    if (version !== 0 && version !== 1) throw new Error("unsupported database version")
    if (version === 0) db.exec(`
        CREATE TABLE member_proposals (
            id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL
        ) STRICT, WITHOUT ROWID;
        CREATE TABLE publication_spends (nullifier TEXT PRIMARY KEY) STRICT, WITHOUT ROWID;
    `)
    db.exec(`
        ALTER TABLE member_proposals ADD COLUMN expires_on TEXT;
        CREATE INDEX candidate_deadlines ON member_proposals(expires_on) WHERE expires_on IS NOT NULL;
        CREATE TABLE candidate_removals (
            proposal TEXT PRIMARY KEY, reason TEXT NOT NULL, day TEXT NOT NULL
        ) STRICT, WITHOUT ROWID;
        PRAGMA user_version = 3;
    `)
}

function removeCandidate(db, id, reason, day) {
    const removed = db.prepare("DELETE FROM member_proposals WHERE id = ? AND expires_on IS NOT NULL").run(id)
    if (!removed.changes) return false
    db.prepare("DELETE FROM supports WHERE proposal = ?").run(id)
    db.prepare("INSERT INTO candidate_removals VALUES (?, ?, ?)").run(id, reason, day)
    return true
}

// The clock and transaction belong to the verifier. Anonymous envelopes cannot supply a date.
export function withActiveBoard(db, clock, action) {
    return transaction(db, () => {
        const day = clock().toISOString().slice(0, 10)
        const due = db.prepare("SELECT id FROM member_proposals WHERE expires_on < ?").all(day)
        for (const { id } of due) removeCandidate(db, id, "expired", day)
        return action(day, due.length)
    })
}

export function moderation(db, command, input, clock = systemClock) {
    const removing = command === "remove" && hasKeys(input, ["proposal", "reason"])
        && typeof input.proposal === "string" && ["spam", "unintelligible", "identifying-information"].includes(input.reason)
    if (!removing && !(command === "sweep" && hasKeys(input, []))) return "invalid"
    // Refuse a wrong/empty database before installing anything.
    if (!db.prepare("SELECT name FROM sqlite_schema WHERE name='shared_trial'").get()) {
        db.prepare("SELECT root FROM cohort WHERE singleton = 1").get()
    }
    upgradeBoard(db, clock)
    return withActiveBoard(db, clock, (day, expired) => {
        if (command === "sweep") return { expired }
        return removeCandidate(db, input.proposal, input.reason, day) ? "removed" : "unavailable"
    })
}
