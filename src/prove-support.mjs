import { Group } from "@semaphore-protocol/group"
import { generateProof } from "@semaphore-protocol/proof"
import { DEPTH, publicationInputs, supportInputs } from "./protocol.mjs"

// root is the operator-pinned public root for this voting round.
async function proveMembership(identity, snapshot, pinnedRoot, { message, scope }, artifacts) {
    const group = new Group(snapshot.members)
    if (group.root.toString() !== pinnedRoot || snapshot.root !== pinnedRoot
        || group.indexOf(identity.commitment) < 0) throw new Error("invalid cohort")
    return generateProof(identity, group, message, scope, DEPTH, artifacts)
}

export async function proveSupport(identity, snapshot, pinnedRoot, proposal, artifacts, draft) {
    const inputs = supportInputs(proposal, draft)
    return { proposal, proof: await proveMembership(identity, snapshot, pinnedRoot, inputs, artifacts) }
}

export async function provePublication(identity, snapshot, pinnedRoot, draft, artifacts) {
    const inputs = publicationInputs(draft)
    return { draft, proof: await proveMembership(identity, snapshot, pinnedRoot, inputs, artifacts) }
}
