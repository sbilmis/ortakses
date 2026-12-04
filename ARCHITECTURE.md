# Architecture

The main browser page now serves a persistent, open synthetic trial. Each visitor reads the same catalog. Shared trial writes use independent browser-generated action keys. Clearing site data or switching profiles permits another vote, and visible count changes may reveal activity. The institutional proof experiment and the isolated browser rehearsal at `/practice.html` retain their separate membership checks. [Shared trial decision](docs/adr/0008-shared-open-trial.md)

## Decision and trust boundaries

OrtakSes counts anonymous expressions of support. A knows who may join. B checks that each support originates from some member of the authorized group and that the group member has not already supported that proposal. A client holding the secret is a third trust boundary. An operator who controls the client can defeat both services' protections.

| Component | What it handles | Who should operate it |
| --- | --- | --- |
| Eligibility service A | Stable local eligibility subject, eligibility decision, public commitment, lifecycle state. The synthetic adapter also stores a ticket digest. | A registrar with access to the institutional directory. A must have no access to B's traffic, database or keys. |
| Client | High-entropy Semaphore secret, public cohort, verified public proposal manifest, action selected by the member. Generates the proof locally. | Participant on a trusted device using a verifiable distribution. |
| Participation service B | Approved common root, immutable proposal definitions, proof envelope in memory, proposal and spent nullifier in storage. | An independent operator with separate infrastructure and credentials. B must have no IdP, institutional subject or session integration. |
| Governance and oversight, planned | Signed root approvals, public moderation reasons, official responses, review of batch totals and independent software builds. | Representatives authenticate on a separate administrative origin. Trustees should span independent interests. |

In the CLI PoC, two short-lived executables take input on stdin and open distinct SQLite files. A third process simulates the clients and the trusted operator on one machine. The operating-system account can read all files and inspect processes. This realizes message boundaries and tests database separation. Actual operator independence requires separate administration, secrets, backups and network paths.

## From enrollment to support

1. Run A's trusted initialization. It creates twelve synthetic eligible subjects and gives the private harness a random 256-bit enrollment ticket for each. A saves a digest. A real adapter would authenticate the member at the registrar and reduce the IdP assertion to a stable, institution-scoped internal subject.
2. The client creates a fresh Semaphore Identity using the SDK's random key generation. It submits its public commitment, fixture subject and ticket **only to A**. A checks the ticket and atomically assigns one unique commitment to the subject. Retrying the same binding succeeds. A fresh binding for an enrolled subject is refused.
3. A seals the complete roster. The public snapshot contains all commitments in deterministic lexical order and their shared root. Clients download the same snapshot and construct their Merkle paths locally. A never serves a per-proposal membership check. B's operator pins only the root before accepting submissions. The PoC trusts this handoff. A live system needs an authenticated common manifest, anti-equivocation witnesses, a defined expiry and an independent count of legitimately admitted members.
4. The client checks the root, membership and proposal, then computes the public scope and message. It runs the official prover with the local, hash-checked depth-4 WASM and zkey. The secret, commitment, index, enrollment ticket and Merkle path stay out of the voting request.
5. B accepts the exact two-field envelope (proposal ID, proof). It selects the scope, message, allowed root, depth and verification key independently of the sender. It checks decimal encodings, field ranges, the eight packed proof coordinates and the Groth16 proof. A valid proof for another group or statement is insufficient.
6. One SQLite statement inserts the proposal ID and nullifier under a composite primary key. A conflict returns a duplicate. Both proof retries and concurrent independent proofs for the same member and proposal converge on this key. Each proposal count is the number of rows for it. There is no separately incremented counter to lose on a crash.

## Public transcript

The fixture encodes ordered arrays of strings with JSON.stringify, hashes UTF-8 bytes with SHA-256, and represents the digest as an unsigned decimal integer. The seeded proposals use fixed ASCII titles. Member submissions use canonical Unicode text and content-derived IDs. Standard Node cryptography and Semaphore provide the primitives. Scope encoding is an application-level contract.

```text
scope   = digest(["OrtakSes", "v1", deploymentUUID, institutionUUID, "support", immutableProposalID])
message = digest(["OrtakSes", "v1", "support-intent", scope, seededProposalTextOrContentDerivedID])
```

Semaphore hashes these public numerical inputs internally for use in its circuit. Its nullifier depends on the secret scalar and hashed scope. The root, batch, eligibility epoch, current date and vote choice cannot reset the uniqueness domain. Future choices within one ballot must share one scope and bind the selected choice in the message. A material edit to a proposal requires public versioning and explicit treatment of existing supports. A protocol upgrade must preserve the scope used by an existing proposal until closure. [Upstream circuit](https://docs.semaphore.pse.dev/technical-reference/circuits) · [Implementation](src/protocol.mjs)

The two UUIDs and the seeded proposals are synthetic constants shared by all copies of this fixture. Provision distinct deployment and institution IDs before admitting any real users. Reserve IDs permanently and require clients to validate the same public proposal manifest. Duplicate IDs or personalized manifests can cause selective rejection, cross-proposal linkage or double counting. Cross-institution enrollment should use independent identity secrets as well as isolated group roots and domains.

## Persistence and lifecycle

A's roster is keyed by subject and has a unique commitment. Only A stores the subject-to-commitment mapping. B stores the approved root, immutable public proposal content, separate publication spends and per-proposal support spends in WITHOUT ROWID tables. B stores coarse UTC candidate deadlines and removal days. Individual votes have no timestamp. B drops the proof after verification. B cannot reconstruct an independently verifiable election transcript from these rows. Its operator could omit or fabricate rows. Disk journals, snapshots and filesystem dates can reveal sequencing beyond the logical schemas.

One membership round serves all proposals in the PoC. There is no in-place root change, credential expiry timer or individual mid-round revocation. Identical-secret recovery preserves the nullifier. Without that secret, access is lost for the round. Replacement and renewal in production require all proposals eligible under the old credential to have closed permanently before the new credential can be used for them. For urgent removal under a frozen root, suspend the affected round. Decide and disclose how suspended proposals close and what happens to accepted supports. Do not silently restart them under a fresh ID. [Lifecycle decision](docs/adr/0002-membership-lifecycle.md)

## MVP design to validate

- **Eligibility adapters.** Prefer OIDC at A with issuer, audience, state, nonce and signature validation. Key accounts by issuer and persistent subject. LDAP needs protected transport and a stable directory object ID. SAML needs validated assertions, stable subject mapping and replay protection. Email ownership alone can map aliases or shared mailboxes to multiple credentials. Use it only with an authoritative roster and a one-person mapping. Publish enrollment batches separately from voting windows.
- **Anonymous authorship.** The practice round implements one proposal per member in a fixed window, with a publication proof binding the title, category and body. [Publication decision](docs/adr/0005-anonymous-proposal-submission.md) A distinct submission scope prevents linking an author's support to their submission. Limit content size, disallow attachments and embedded remote media initially, and explain content-based identification before submission. The candidate decision record carries the ID, fixed reason and UTC day. Staff accountability needs an independently controlled moderator interface. Publish changes in batches. Participant identities never enter the moderation plane.
- **Public board.** A first-party static, bilingual client can serve browsing, search, categories, status, deadlines and one-click proof generation without account cookies, third-party resources or personalized feeds. Prototype keyboard, screen reader, mobile proving cost and offline verification before choosing a UI framework. Next.js server rendering adds an identity-sensitive request path and is unnecessary for the initial board. A small Node/TypeScript API and client are reasonable for the MVP. Plain Node ESM avoids a transpiler for this experiment.
- **Persistence.** PostgreSQL suits several verifier processes and durable batched publication. Carry the unique key and fail-closed policy into PostgreSQL. Check eligibility window, approved root, deadline and spend atomically at acceptance. Keep exact arrival times out of application rows. Test races with closure, restore, and retried requests. SQLite provides real concurrency and durability for this single-host experiment.
- **Result integrity.** Evaluate an independently witnessed, shuffled batch of accepted public proofs and sealed commitments to batches. Independent counters can verify the root, message and uniqueness before signing aggregates. A mechanism for detecting omission still needs design. Publishing raw proofs permanently enables future linkage if secrets leak and may enable receipts or coercion. Resolve evidence retention, inclusion challenges and disclosure together before collecting real votes.
- **Hosting and releases.** Compose could describe each operator's stack separately. A single Compose host or shared cloud administrator remains a single trust domain. Evaluate Nginx or Caddy against measured privacy behavior, including error paths. Use pinned image digests, separate networks and keys, mandatory TLS, a static client release and independently reproduced builds. GitHub Actions is a candidate for testing synthetic builds after publication approval. No hosted CI, IdP, proxy or blockchain is required by the PoC.

## Questions that block a pilot

Who independently vouches for the public cohort and enforces one subject per person? What operational event suspends a round and who may resume it? Which client can a participant independently verify on a personal device? Can inclusion be checked while resisting receipts and avoiding exact activity times? What release policy protects the smallest eligible group against differencing? Who may modify, audit or restore each system, and what outside network records exist? The acceptance gates and owners by role are in the [roadmap](ROADMAP.md).

## Private browser rehearsal

The isolated page at `/practice.html` reuses the CLI eligibility, proof construction and participation handlers. sql.js implements the SQLite interface against separate in-memory databases in a browser worker. The helper acting as a fixture registrar runs in that worker and uses random tickets. The browser obtains, checks and uses the local proving artifacts. That rehearsal processes participation inside its worker. Reloading discards the entire electorate and tally. [Test procedure](docs/practice.md)

New submissions enter Candidates. The tenth distinct verified supporter promotes the row in the same write transaction. A pending row expires after its last eligible UTC day or can be removed by a moderator using B’s local operator command. [Candidate lifecycle](docs/adr/0006-candidate-review.md) · [Ten-support threshold and migration](docs/adr/0016-ten-supports.md)

For a shared board, provision one installation per institution with independently controlled enrollment and participation services. The checked-in Compose file packages the open trial with a persistent volume and includes the isolated browser rehearsal. [Installation boundaries and pilot acceptance](docs/adr/0007-institution-deployment.md)

## Secret approval rounds

An optional Compose service collects signed Belenios ciphertexts. It uses a frozen election and a dedicated volume, a separate enrollment process and offline trustees. [Secret round decision](docs/adr/0009-secret-approval-rounds.md)

In the single-host fictional rehearsal the operator runs the offline key and voter tools on the collector host. The collector imports the public archive and persists an explicit host-held-key disclosure with the round. [Deployment decision](docs/adr/0011-host-held-fictional-keys.md)
