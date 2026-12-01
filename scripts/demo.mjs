import assert from "node:assert/strict"
import { createFixture } from "./fixture.mjs"
import { support } from "../src/client.mjs"

const fixture = await createFixture()
try {
    const { identities: [member], snapshot, submit } = fixture
    const first = await support(member, snapshot, snapshot.root, "proposal-001")
    const second = await support(member, snapshot, snapshot.root, "proposal-002")
    assert.deepEqual((await Promise.all([submit(first), submit(first)])).sort(), ["accepted", "duplicate"])
    assert.equal(await submit(second), "accepted")
    assert.notEqual(first.proof.nullifier, second.proof.nullifier)
    console.log("Twelve synthetic members enrolled. Two concurrent submissions counted once.")
    console.log("The same member supported a second proposal with a distinct nullifier.")
} finally {
    await fixture.cleanup()
    await globalThis.curve_bn128?.terminate()
}
