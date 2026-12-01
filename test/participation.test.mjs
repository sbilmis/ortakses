import { after, before, beforeEach, describe, it } from "node:test"
import assert from "node:assert/strict"
import { DatabaseSync } from "node:sqlite"
import { randomUUID } from "node:crypto"
import { dirname, join } from "node:path"
import { Identity } from "@semaphore-protocol/identity"
import { Group } from "@semaphore-protocol/group"
import { generateProof, verifyProof } from "@semaphore-protocol/proof"
import { call, createFixture } from "../scripts/fixture.mjs"
import { propose, support } from "../src/client.mjs"
import { checkBytes, readArtifacts } from "../src/artifacts.mjs"
import { SCALAR_FIELD } from "../src/fields.mjs"
import { participation } from "../src/participation.mjs"
import { nextMonth } from "../src/candidates.mjs"
import { DEPTH, proposalId, starterProposals, supportInputs } from "../src/protocol.mjs"

describe("single frozen synthetic cohort", () => {
    let f, first, second, artifacts, voterDb
    const submit = request => call("participation", "submit", voterDb, request)
    before(async () => {
        f = await createFixture()
        artifacts = await readArtifacts()
        first = await support(f.identities[0], f.snapshot, f.snapshot.root, "proposal-001")
        second = await support(f.identities[0], f.snapshot, f.snapshot.root, "proposal-002")
    })
    beforeEach(async () => {
        voterDb = join(dirname(f.voterDb), randomUUID() + ".sqlite")
        await call("participation", "init", voterDb, { root: f.snapshot.root })
    })
    after(async () => {
        await f?.cleanup()
        await globalThis.curve_bn128?.terminate()
    })

    it("issues a common snapshot and verifies knowledge of a member secret", async () => {
        assert.equal(f.snapshot.members.length, 12)
        assert.ok(f.snapshot.members.includes(f.identities[0].commitment.toString()))
        assert.equal(first.proof.merkleTreeRoot, f.snapshot.root)
        assert.equal(await verifyProof(first.proof), true)
        assert.equal(await f.enroll("fixture-1", f.identities[0]), "enrolled")
        assert.equal(await f.enroll("outsider", new Identity()), "denied")
    })

    it("resolves racing first enrollments, shared commitments and incomplete cohorts", async () => {
        const db = join(dirname(f.issuerDb), "registration-race.sqlite")
        const tickets = await call("eligibility", "init", db)
        const enroll = (subject, commitment) => call("eligibility", "enroll", db, {
            subject, commitment, ticket: tickets.find(entry => entry.subject === subject).ticket
        })
        const candidates = f.identities.slice(0, 2).map(id => id.commitment.toString())
        assert.equal(await call("eligibility", "enroll", db, {
            subject: "fixture-1", ticket: tickets[1].ticket, commitment: candidates[0]
        }), "denied")
        assert.equal(await call("eligibility", "enroll", db, {
            subject: "fixture-1", commitment: candidates[0]
        }), "denied")
        const outcomes = await Promise.all(candidates.map(key => enroll("fixture-1", key)))
        assert.deepEqual([...outcomes].sort(), ["denied", "enrolled"])
        assert.equal(await enroll("fixture-2", candidates[outcomes.indexOf("enrolled")]), "denied")
        assert.equal(await enroll("fixture-2", "0"), "denied")
        assert.equal(await call("eligibility", "seal", db), "incomplete")
    })

    it("freezes the scope encoding and binds the support intent to proposal text", () => {
        assert.deepEqual(supportInputs("proposal-001"), {
            scope: "76063926800876991553380823038953320199519512774206854563021067866776074749593",
            message: "115189042998406180682592868063238090512173449473427933528153485537538208252290"
        })
        assert.notEqual(first.proof.scope, second.proof.scope)
        assert.notEqual(first.proof.message, second.proof.message)
    })

    it("accepts one of two concurrent independent proofs and rejects later replays after restart", async () => {
        const retry = await support(f.identities[0], f.snapshot, f.snapshot.root, first.proposal)
        assert.equal(retry.proof.nullifier, first.proof.nullifier)
        assert.notDeepEqual(retry.proof.points, first.proof.points)
        assert.deepEqual((await Promise.all([submit(first), submit(retry)])).sort(), ["accepted", "duplicate"])
        assert.equal(await submit(first), "duplicate")
    })

    it("accepts the same member on a second proposal and another member on the first", async () => {
        assert.equal(await submit(first), "accepted")
        assert.notEqual(first.proof.nullifier, second.proof.nullifier)
        assert.equal(await submit(second), "accepted")
        const other = await support(f.identities[1], f.snapshot, f.snapshot.root, first.proposal)
        assert.notEqual(other.proof.nullifier, first.proof.nullifier)
        assert.equal(await submit(other), "accepted")
    })

    it("rejects a valid proof from an unauthorized cohort and refuses to replace the trusted root", async () => {
        const outsider = new Identity()
        const group = new Group([outsider.commitment, f.identities[1].commitment])
        const { scope, message } = supportInputs(first.proposal)
        const proof = await generateProof(outsider, group, message, scope, DEPTH, artifacts)
        assert.equal(await verifyProof(proof), true)
        assert.equal(await submit({ proposal: first.proposal, proof }), "invalid")
        await assert.rejects(call("participation", "init", voterDb, { root: group.root.toString() }))
        await assert.rejects(support(outsider, f.snapshot, f.snapshot.root, first.proposal))
        await assert.rejects(support(f.identities[0], f.snapshot, group.root.toString(), first.proposal))
    })

    it("rejects altered proofs, invalid envelopes and wrong scope, message, depth or root", async () => {
        const group = new Group(f.snapshot.members)
        const { scope } = supportInputs(first.proposal)
        const differentIntent = await generateProof(f.identities[0], group, 7n, scope, DEPTH, artifacts)
        assert.equal(await verifyProof(differentIntent), true)
        const cases = [
            { proposal: second.proposal, proof: first.proof },
            { proposal: "unused", proof: first.proof },
            { ...first, account: "fixture-1" },
            { proposal: first.proposal, proof: differentIntent },
            ...[
                { points: second.proof.points }, { points: ["0"] }, { message: "-1" },
                { scope: second.proof.scope }, { merkleTreeDepth: 3 }, { merkleTreeRoot: "0" },
                { nullifier: "0" + first.proof.nullifier }, { nullifier: SCALAR_FIELD.toString() },
                { nullifier: 12 }, { commitment: f.identities[0].commitment.toString() }
            ].map(overrides => ({ ...first, proof: { ...first.proof, ...overrides } }))
        ]
        for (const request of cases) assert.equal(await submit(request), "invalid")
    })

    it("blocks a fresh secret for the same subject and preserves the original secret's nullifier", async () => {
        const fresh = new Identity()
        assert.equal(await f.enroll("fixture-1", fresh), "denied")
        assert.deepEqual(await call("eligibility", "seal", f.issuerDb), f.snapshot)
        await assert.rejects(support(fresh, f.snapshot, f.snapshot.root, first.proposal))
        assert.equal(await submit(first), "accepted")
        const recovered = Identity.import(f.identities[0].export())
        const retry = await support(recovered, f.snapshot, f.snapshot.root, first.proposal)
        assert.equal(await submit(retry), "duplicate")
    })

    it("persists only the authorized root and proposal-scoped spent identifiers on B", async () => {
        assert.equal(await submit(first), "accepted")
        assert.equal(await submit(second), "accepted")
        const db = new DatabaseSync(voterDb, { readOnly: true })
        try {
            const names = db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name").all()
            assert.deepEqual(names.map(row => row.name), ["candidate_removals", "cohort", "member_proposals", "publication_spends", "supports"])
            const columns = table => db.prepare("SELECT name FROM pragma_table_info(?)").all(table).map(row => row.name)
            assert.deepEqual(columns("member_proposals"), ["id", "title", "description", "category", "expires_on"])
            assert.deepEqual(columns("candidate_removals"), ["proposal", "reason", "day"])
            assert.deepEqual(columns("publication_spends"), ["nullifier"])
            assert.deepEqual(columns("supports"), ["proposal", "nullifier"])
            assert.deepEqual(columns("cohort"), ["singleton", "root"])
            const rows = db.prepare("SELECT * FROM supports").all()
            assert.deepEqual(rows.map(r => r.proposal).sort(), ["proposal-001", "proposal-002"])
            for (const row of rows) {
                assert.match(row.nullifier, /^[0-9]+$/)
                assert.ok(!f.snapshot.members.includes(row.nullifier))
            }
        } finally {
            db.close()
        }
        const dbA = new DatabaseSync(f.issuerDb, { readOnly: true })
        try {
            const tables = dbA.prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name").all()
            assert.deepEqual(tables.map(row => row.name), ["roster", "sealed"])
            assert.deepEqual(Object.keys(dbA.prepare("SELECT * FROM roster LIMIT 1").get()), ["subject", "ticket_digest", "commitment"])
            assert.deepEqual(Object.keys(dbA.prepare("SELECT * FROM sealed").get()), ["root"])
        } finally {
            dbA.close()
        }
    })

    it("publishes an eligible member's immutable text once and accepts independent support", async () => {
        const draft = { category: "resources", title: "More desk lamps", description: "Use adjustable lights." }
        const envelope = await propose(f.identities[0], f.snapshot, f.snapshot.root, draft)
        const publish = request => call("participation", "publish", voterDb, request)
        for (const changes of [{ category: "other" }, { title: "Changed" }, { description: "Changed" }]) {
            assert.equal(await publish({ ...envelope, draft: { ...draft, ...changes } }), "invalid")
        }
        assert.equal(await publish({ ...envelope, subject: "fixture-1" }), "invalid")
        assert.equal(await publish({ ...envelope, proof: first.proof }), "invalid")
        const outsider = new Identity()
        const group = new Group([outsider.commitment, f.identities[1].commitment])
        const foreign = { members: group.members.map(String), root: group.root.toString() }
        assert.equal(await publish(await propose(outsider, foreign, foreign.root, draft)), "invalid")
        const id = proposalId(draft)
        const vote = await support(f.identities[0], f.snapshot, f.snapshot.root, id, draft)
        assert.equal(await submit(vote), "invalid")
        assert.notEqual(vote.proof.nullifier, envelope.proof.nullifier)
        assert.equal(await publish(envelope), "created")
        assert.equal(await publish(envelope), "exists")
        const catalog = await call("participation", "list", voterDb)
        const { expiresOn, ...listed } = catalog.find(item => item.id === id)
        assert.match(expiresOn, /^\d{4}-\d{2}-\d{2}$/)
        assert.deepEqual(listed, { id, ...draft, stage: "candidate", count: 0 })
        assert.equal(await submit({ proposal: id, proof: envelope.proof }), "invalid")
        assert.equal(await submit(vote), "accepted")
        assert.equal(await submit(vote), "duplicate")
        assert.equal(await submit(await support(f.identities[1], f.snapshot, f.snapshot.root, id, draft)), "accepted")
        assert.equal(await submit(first), "accepted")
        const db = new DatabaseSync(voterDb, { readOnly: true })
        try {
            assert.equal(db.prepare("SELECT count(*) AS n FROM supports WHERE proposal = ?").get(id).n, 2)
            assert.equal(db.prepare("SELECT count(*) AS n FROM publication_spends").get().n, 1)
        } finally { db.close() }
    })

    it("atomically spends one publication slot across competing proposals", async () => {
        const draft = { category: "other", title: "Shared tools", description: "" }
        const secondDraft = { ...draft, title: "Shared notices" }
        const publish = request => call("participation", "publish", voterDb, request)
        const firstTry = await propose(f.identities[0], f.snapshot, f.snapshot.root, draft)
        const secondTry = await propose(f.identities[0], f.snapshot, f.snapshot.root, secondDraft)
        assert.equal(firstTry.proof.nullifier, secondTry.proof.nullifier)
        const decisions = await Promise.all([publish(firstTry), publish(secondTry)])
        assert.deepEqual([...decisions].sort(), ["created", "limit"])
        const [used, free] = decisions[0] === "created" ? [draft, secondDraft] : [secondDraft, draft]
        assert.equal(await publish(await propose(f.identities[1], f.snapshot, f.snapshot.root, used)), "exists")
        assert.equal(await publish(await propose(f.identities[1], f.snapshot, f.snapshot.root, free)), "created")
    })

    it("upgrades an earlier database without reopening an already spent support", async () => {
        assert.equal(await submit(first), "accepted")
        const db = new DatabaseSync(voterDb)
        try {
            db.exec("DROP TABLE member_proposals; DROP TABLE publication_spends; DROP TABLE candidate_removals; PRAGMA user_version = 0")
        } finally { db.close() }
        assert.equal((await call("participation", "list", voterDb)).length, starterProposals.length)
        assert.equal(await submit(first), "duplicate")
    })

    it("opens remote work directly as a proposal and counts one support per member", async () => {
        const id = "proposal-003"
        const lookup = async () => (await call("participation", "list", voterDb)).find(row => row.id === id)
        assert.deepEqual(await lookup(), { id, title: "Offer a remote work option.", category: "flexible-work",
            description: "", stage: "proposal", expiresOn: null, count: 0 })
        const vote = await support(f.identities[0], f.snapshot, f.snapshot.root, id)
        assert.equal(await submit(vote), "accepted")
        assert.equal(await submit(vote), "duplicate")
        assert.equal((await lookup()).count, 1)
    })

    it("promotes at eleven distinct supporters atomically and preserves every spent vote", async () => {
        const draft = { title: "A shared reading room", category: "resources", description: "" }
        const id = proposalId(draft)
        const list = async () => (await call("participation", "list", voterDb)).find(row => row.id === id)
        const publish = await propose(f.identities[0], f.snapshot, f.snapshot.root, draft)
        assert.equal(await call("participation", "publish", voterDb, publish), "created")
        const proofFor = member => support(member, f.snapshot, f.snapshot.root, id, draft)
        for (const member of f.identities.slice(0, 10)) assert.equal(await submit(await proofFor(member)), "accepted")
        assert.equal((await list()).stage, "candidate")
        assert.equal((await list()).count, 10)
        const eleventh = await proofFor(f.identities[10])
        assert.deepEqual((await Promise.all([submit(eleventh), submit(eleventh)])).sort(), ["accepted", "duplicate"])
        assert.deepEqual(await list(), { id, ...draft, expiresOn: null, stage: "proposal", count: 11 })
        assert.equal(await submit(await proofFor(f.identities[0])), "duplicate")
        assert.equal(await call("moderation", "remove", voterDb, { proposal: id, reason: "spam" }), "unavailable")
        assert.equal(await submit(await proofFor(f.identities[11])), "accepted")
        const db = new DatabaseSync(voterDb)
        try {
            const catalog = await participation(db, "list", {}, () => new Date("2100-01-01T00:00:00Z"))
            assert.equal(catalog.find(row => row.id === id).count, 12)
        } finally { db.close() }
    })

    it("expires through a trusted calendar cutoff, purges support and blocks stale proofs", async () => {
        assert.equal(nextMonth("2028-01-31"), "2028-02-29")
        assert.equal(nextMonth("2027-01-31"), "2027-02-28")
        assert.equal(nextMonth("2026-12-31"), "2027-01-31")
        const draft = { title: "Shared fixtures", category: "other", description: "" }
        const id = proposalId(draft)
        const request = await propose(f.identities[0], f.snapshot, f.snapshot.root, draft)
        const vote = await support(f.identities[0], f.snapshot, f.snapshot.root, id, draft)
        const db = new DatabaseSync(voterDb)
        let now = "2028-01-31T22:45:00Z"
        const run = (command, data = {}) => participation(db, command, data, () => new Date(now))
        try {
            assert.equal(await run("publish", request), "created")
            assert.equal((await run("list")).find(row => row.id === id).expiresOn, "2028-02-29")
            now = "2028-02-29T23:59:59Z"
            assert.equal(await run("submit", vote), "accepted")
            for (const member of f.identities.slice(1, 10)) {
                const endorsement = await support(member, f.snapshot, f.snapshot.root, id, draft)
                assert.equal(await run("submit", endorsement), "accepted")
            }
            assert.equal((await run("list")).find(row => row.id === id).count, 10)
            const eleventh = await support(f.identities[10], f.snapshot, f.snapshot.root, id, draft)
            now = "2028-03-01T00:00:00Z"
            assert.equal(await run("submit", eleventh), "invalid")
            assert.equal((await run("list")).length, starterProposals.length)
            assert.equal(db.prepare("SELECT count(*) AS n FROM supports").get().n, 0)
            assert.equal(await run("publish", request), "closed")
            assert.deepEqual((await run("decisions")).map(row => ({ ...row })), [{ proposal: id, reason: "expired", day: "2028-03-01" }])
            assert.equal(db.prepare("SELECT count(*) AS n FROM publication_spends").get().n, 1)
        } finally { db.close() }
    })

    it("allows reason-coded removal only through the operator command, with an auditable outcome", async () => {
        const draft = { title: "Remove this fixture", category: "other", description: "Synthetic filler" }
        const id = proposalId(draft)
        const item = { proposal: id, reason: "unintelligible" }
        const request = await propose(f.identities[0], f.snapshot, f.snapshot.root, draft)
        const vote = await support(f.identities[1], f.snapshot, f.snapshot.root, id, draft)
        assert.equal(await call("participation", "publish", voterDb, request), "created")
        assert.equal(await submit(vote), "accepted")
        assert.equal(await call("participation", "remove", voterDb, item), "invalid")
        assert.equal(await call("moderation", "remove", voterDb, { ...item, reason: "unpopular" }), "invalid")
        assert.equal(await call("moderation", "remove", voterDb, { ...item, proposal: first.proposal }), "unavailable")
        assert.equal(await call("moderation", "remove", voterDb, item), "removed")
        assert.equal(await call("moderation", "remove", voterDb, item), "unavailable")
        assert.equal(await submit(vote), "invalid")
        assert.equal(await call("participation", "publish", voterDb, request), "closed")
        assert.equal(await call("participation", "publish", voterDb, await propose(f.identities[0], f.snapshot, f.snapshot.root, { ...draft, title: "Another draft" })), "limit")
        assert.equal((await call("participation", "list", voterDb)).length, starterProposals.length)
        const decisions = await call("participation", "decisions", voterDb)
        assert.equal(decisions.length, 1)
        assert.deepEqual(decisions[0], { ...item, day: decisions[0].day })
        assert.match(decisions[0].day, /^\d{4}-\d{2}-\d{2}$/)
        assert.deepEqual(await call("moderation", "sweep", voterDb), { expired: 0 })
        const db = new DatabaseSync(voterDb)
        try { assert.equal(db.prepare("SELECT count(*) AS n FROM supports WHERE proposal = ?").get(id).n, 0) }
        finally { db.close() }
    })

    it("keeps previously published version-one proposals and their support through migration", async () => {
        const draft = { title: "Legacy noticeboard", category: "resources", description: "" }
        const id = proposalId(draft)
        const vote = await support(f.identities[0], f.snapshot, f.snapshot.root, id, draft)
        const db = new DatabaseSync(voterDb)
        try {
            db.exec("DROP TABLE candidate_removals; DROP INDEX candidate_deadlines; ALTER TABLE member_proposals DROP COLUMN expires_on; PRAGMA user_version = 1")
            db.prepare("INSERT INTO member_proposals VALUES (?, ?, ?, ?)").run(id, draft.title, draft.description, draft.category)
            db.prepare("INSERT INTO supports VALUES (?, ?)").run(id, vote.proof.nullifier)
        } finally { db.close() }
        const catalogs = await Promise.all([call("participation", "list", voterDb), call("participation", "list", voterDb)])
        for (const catalog of catalogs) assert.deepEqual(catalog.find(row => row.id === id), { id, ...draft, count: 1, expiresOn: null, stage: "proposal" })
        assert.equal(await submit(vote), "duplicate")
    })

    it("refuses mismatched proving artifacts before witness generation", () => {
        assert.throws(() => checkBytes("semaphore-4.wasm", Buffer.from("fixture")), /digest/)
    })
})
