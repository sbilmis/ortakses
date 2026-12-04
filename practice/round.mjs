import initSqlJs from "sql.js"
import { hexlify, getBytes } from "ethers/utils"
import { randomBytes, sha256 } from "ethers/crypto"
import { Group } from "@semaphore-protocol/group"
import { Identity } from "@semaphore-protocol/identity"
import { pins } from "../src/artifact-pins.mjs"
import { promotionThreshold } from "../src/candidates.mjs"
import { eligibility } from "../src/eligibility.mjs"
import { participation } from "../src/participation.mjs"
import { provePublication, proveSupport } from "../src/prove-support.mjs"
import { proposalId, validDraft } from "../src/protocol.mjs"
import { practiceDatabase } from "./database.mjs"

let round
let busy = false

async function readLocalAsset(name) {
    const response = await fetch(new URL(name, self.location.href), {
        credentials: "omit", referrerPolicy: "no-referrer", redirect: "error"
    })
    if (!response.ok) throw new Error("asset unavailable")
    return new Uint8Array(await response.arrayBuffer())
}

async function start(examples) {
    const [SQL, wasm, zkey] = await Promise.all([
        readLocalAsset("sql-wasm-browser.wasm").then(wasmBinary => initSqlJs({ wasmBinary })),
        readLocalAsset("semaphore-4.wasm"), readLocalAsset("semaphore-4.zkey")
    ])
    if (sha256(wasm) !== "0x" + pins["semaphore-4.wasm"] || sha256(zkey) !== "0x" + pins["semaphore-4.zkey"]) {
        throw new Error("artifact integrity")
    }
    const issuer = practiceDatabase(SQL)
    const voter = practiceDatabase(SQL)
    // This adapter is used only by the in-tab synthetic registrar.
    const tickets = {
        create: () => hexlify(randomBytes(32)).slice(2),
        digest: value => getBytes(sha256(new TextEncoder().encode(value))),
        equal: (a, b) => hexlify(a) === hexlify(b)
    }
    const passes = eligibility(issuer, "init", {}, tickets)
    const members = []
    for (const pass of passes) {
        const identity = new Identity()
        const result = eligibility(issuer, "enroll", { ...pass, commitment: identity.commitment.toString() }, tickets)
        if (result !== "enrolled") throw new Error("enrollment failed")
        members.push(identity)
    }
    const snapshot = eligibility(issuer, "seal", {}, tickets)
    await participation(voter, "init", { root: snapshot.root })
    round = { members, snapshot, voter, artifacts: { wasm, zkey }, clockOffset: 0 }
    for (const [index, { id, draft }] of examples.entries()) {
        // Separate synthetic authors leave the tester's publication slot available.
        const outcome = await publish(draft, members[index + 1])
        if (outcome.result !== "created" || outcome.proposal !== id) throw new Error("invalid practice candidate")
    }
    return { result: "ready", members: members.length }
}

const practiceClock = () => new Date(Date.now() + round.clockOffset)
const board = (command, input = {}) => participation(round.voter, command, input, practiceClock)

async function publish(draft, author = round.members[0]) {
    if (!validDraft(draft)) return { result: "invalidContent" }
    const { snapshot, artifacts } = round
    const request = await provePublication(author, snapshot, snapshot.root, draft, artifacts)
    return { result: await board("publish", request), proposal: proposalId(draft) }
}

async function vote(member, snapshot, proposal, draft) {
    const request = await proveSupport(member, snapshot, snapshot.root, proposal, round.artifacts, draft)
    return { result: await board("submit", request), nullifier: request.proof.nullifier }
}

async function act(action, proposal, draft) {
    const { members, snapshot } = round
    if (action === "outsider") {
        const other = new Identity()
        const group = new Group([other.commitment, members[0].commitment])
        const foreign = { members: group.members.map(String), root: group.root.toString() }
        const { result } = await vote(other, foreign, proposal)
        return { proposal, result }
    }
    if (action === "support") return { proposal, ...await vote(members[0], snapshot, proposal, draft) }
    if (action === "simulate") {
        let accepted = 0
        for (const member of members.slice(1, promotionThreshold)) {
            const { result } = await vote(member, snapshot, proposal, draft)
            if (result === "accepted") accepted++
        }
        return { result: "simulated", accepted, proposal }
    }
    if (action === "advance") {
        const candidate = (await board("list")).find(item => item.stage === "candidate" && item.id === proposal)
        if (!candidate) return { result: "refreshed" }
        const afterDeadline = Date.parse(candidate.expiresOn + "T00:00:00Z") + 86400000
        round.clockOffset = afterDeadline - Date.now()
        return { result: "advanced" }
    }
    if (action === "refresh") return { result: "refreshed" }
    throw new Error("unknown action")
}

self.onmessage = async ({ data: { action, proposal, draft, examples } }) => {
    if (busy) return
    busy = true
    try {
        let response
        if (action === "start") response = await start(examples)
        else if (action === "publish") response = await publish(draft)
        else response = await act(action, proposal, draft)
        self.postMessage({ ...response, action, catalog: await board("list") })
    } catch {
        self.postMessage({ result: "error" })
    } finally {
        busy = false
    }
}
