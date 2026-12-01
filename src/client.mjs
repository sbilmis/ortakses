import { readArtifacts } from "./artifacts.mjs"
import { provePublication, proveSupport } from "./prove-support.mjs"

export async function support(identity, snapshot, pinnedRoot, proposal, draft) {
    return proveSupport(identity, snapshot, pinnedRoot, proposal, await readArtifacts(), draft)
}

export async function propose(identity, snapshot, pinnedRoot, draft) {
    return provePublication(identity, snapshot, pinnedRoot, draft, await readArtifacts())
}
