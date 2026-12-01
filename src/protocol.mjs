// Canonical public transcript for this single synthetic deployment.
import { sha256 } from "ethers/crypto"

import { hasKeys, isField } from "./fields.mjs"

export const DEPTH = 4

const BASE_FIELD = 21888242871839275222246405745257275088696311157297823662689037894645226208583n
const deployment = "dbd33045-6700-4d96-8c0e-e4ccd4df1cc4"
const institution = "51c5d6c2-b5d3-40bb-bc51-b7ab76d499ec"
export const starterProposals = Object.freeze([
    { id: "proposal-001", title: "Publish a shared maintenance calendar.", category: "other" },
    { id: "proposal-002", title: "Provide a quiet workspace.", category: "other" },
    { id: "proposal-003", title: "Offer a remote work option.", category: "flexible-work" }
].map(row => Object.freeze(row)))
export const proposals = Object.freeze(Object.fromEntries(starterProposals.map(({ id, title }) => [id, title])))
export const categories = Object.freeze(["working-conditions", "flexible-work", "transparency",
    "development", "resources", "administration", "welfare", "other"])

export function validDraft(draft) {
    if (!hasKeys(draft, ["title", "description", "category"]) || !categories.includes(draft.category)) return false
    const { title, description } = draft
    return typeof title === "string" && title.length > 0 && title.length <= 100
        && typeof description === "string" && description.length <= 600
        && [title, description].every(text => text === text.trim().normalize("NFC") && text.isWellFormed())
        && !/[\u0000-\u001f\u007f]/u.test(title) && !/[\u0000-\u0009\u000b-\u001f\u007f]/u.test(description)
}

function digest(parts) {
    const bytes = new TextEncoder().encode(JSON.stringify(parts))
    return BigInt(sha256(bytes)).toString()
}

export function proposalId(draft) {
    if (!validDraft(draft)) throw new Error("invalid proposal content")
    return "member-" + digest(["OrtakSes", "v1", "proposal-content", draft.category, draft.title, draft.description])
}

export function publicationInputs(draft) {
    const scope = digest(["OrtakSes", "v1", deployment, institution, "publish", "practice-window-1"])
    return { scope, message: digest(["OrtakSes", "v1", "publish-intent", scope, proposalId(draft)]) }
}

export function supportInputs(proposal, draft) {
    const seeded = typeof proposal === "string" && Object.hasOwn(proposals, proposal)
    if (!seeded && (!validDraft(draft) || proposalId(draft) !== proposal)) {
        throw new Error("unknown proposal")
    }
    const scope = digest(["OrtakSes", "v1", deployment, institution, "support", proposal])
    const message = digest(["OrtakSes", "v1", "support-intent", scope, seeded ? proposals[proposal] : proposal])
    return { scope, message }
}

export function matchesPolicy(proof, root, expected) {
    return hasKeys(proof, ["merkleTreeDepth", "merkleTreeRoot", "nullifier", "scope", "message", "points"])
        && proof.merkleTreeDepth === DEPTH && proof.merkleTreeRoot === root
        && proof.scope === expected.scope && proof.message === expected.message
        && isField(proof.nullifier) && Array.isArray(proof.points) && proof.points.length === 8
        && proof.points.every(point => isField(point, BASE_FIELD))
}
