import { test } from "node:test"
import assert from "node:assert/strict"
import { randomBytes, createHash, timingSafeEqual } from "node:crypto"
import initSqlJs from "sql.js"
import { Identity } from "@semaphore-protocol/identity"
import { practiceDatabase } from "../practice/database.mjs"
import { eligibility } from "../src/eligibility.mjs"
import { participation } from "../src/participation.mjs"
import { support } from "../src/client.mjs"

test("the browser SQLite adapter applies the same ticket checks and spent key as the CLI", async t => {
    t.after(() => globalThis.curve_bn128?.terminate())
    const SQL = await initSqlJs()
    const issuer = practiceDatabase(SQL), voter = practiceDatabase(SQL)
    const tickets = {
        create: () => randomBytes(32).toString("hex"),
        digest: value => createHash("sha256").update(value).digest(),
        equal: timingSafeEqual
    }
    const passes = eligibility(issuer, "init", {}, tickets)
    const member = new Identity()
    const enrollment = { ...passes[0], commitment: member.commitment.toString() }
    assert.equal(eligibility(issuer, "enroll", { ...enrollment, ticket: passes[1].ticket }, tickets), "denied")
    assert.equal(eligibility(issuer, "enroll", enrollment, tickets), "enrolled")
    for (const pass of passes.slice(1)) {
        assert.equal(eligibility(issuer, "enroll", { ...pass, commitment: new Identity().commitment.toString() }, tickets), "enrolled")
    }
    const snapshot = eligibility(issuer, "seal", {}, tickets)
    assert.equal(await participation(voter, "init", { root: snapshot.root }), "ready")
    const envelope = await support(member, snapshot, snapshot.root, "proposal-001")
    assert.equal(await participation(voter, "submit", envelope), "accepted")
    assert.equal(await participation(voter, "submit", envelope), "duplicate")
    assert.deepEqual(voter.prepare("SELECT count(*) AS n FROM supports").get(), { n: 1 })
})
