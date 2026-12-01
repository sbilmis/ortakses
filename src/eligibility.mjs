import { Group } from "@semaphore-protocol/group"
import { transaction } from "./transaction.mjs"
import { hasKeys, isField } from "./fields.mjs"

const roster = Array.from({ length: 12 }, (_, index) => "fixture-" + (index + 1))

export function eligibility(db, command, input, tickets) {
    if (command === "init" && hasKeys(input, [])) {
        return transaction(db, () => {
            db.exec(`
                CREATE TABLE roster (
                    subject TEXT PRIMARY KEY,
                    ticket_digest BLOB NOT NULL,
                    commitment TEXT UNIQUE
                ) STRICT, WITHOUT ROWID;
                CREATE TABLE sealed (root TEXT PRIMARY KEY) STRICT, WITHOUT ROWID;
            `)
            const add = db.prepare("INSERT INTO roster(subject, ticket_digest) VALUES (?, ?)")
            // Simulate private delivery of a random enrollment ticket to each
            // eligible person. Raw tickets live only in the synthetic harness.
            return roster.map(subject => {
                const ticket = tickets.create()
                add.run(subject, tickets.digest(ticket))
                return { subject, ticket }
            })
        })
    }
    if (command === "enroll" && hasKeys(input, ["subject", "ticket", "commitment"])) {
        const { subject, ticket, commitment } = input
        if (!roster.includes(subject) || !isField(commitment) || commitment === "0") return "denied"
        if (typeof ticket !== "string" || !/^[0-9a-f]{64}$/.test(ticket)) return "denied"
        return transaction(db, () => {
            const row = db.prepare("SELECT ticket_digest, commitment FROM roster WHERE subject = ?").get(subject)
            if (!row || !tickets.equal(row.ticket_digest, tickets.digest(ticket))) return "denied"
            if (row.commitment === commitment) return "enrolled"
            if (row.commitment !== null || db.prepare("SELECT root FROM sealed").get()) return "denied"
            const result = db.prepare(
                "UPDATE OR IGNORE roster SET commitment = ? WHERE subject = ? AND commitment IS NULL"
            ).run(commitment, subject)
            return result.changes === 1 ? "enrolled" : "denied"
        })
    }
    if (command === "seal" && hasKeys(input, [])) {
        return transaction(db, () => {
            const members = db.prepare(
                "SELECT commitment FROM roster WHERE commitment IS NOT NULL ORDER BY commitment COLLATE BINARY"
            ).all().map(row => row.commitment)
            if (members.length !== db.prepare("SELECT count(*) AS n FROM roster").get().n) return "incomplete"
            const root = new Group(members).root.toString()
            const previous = db.prepare("SELECT root FROM sealed").get()
            if (previous && previous.root !== root) throw new Error("roster changed")
            if (!previous) db.prepare("INSERT INTO sealed VALUES (?)").run(root)
            return { root, members }
        })
    }
    return "denied"
}
