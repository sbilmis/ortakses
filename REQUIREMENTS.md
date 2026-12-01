# Requirements and acceptance evidence

“Demonstrated” means observed in the synthetic local CLI. “Design” identifies a requirement whose production acceptance remains open.

| ID | Requirement | Current evidence and acceptance boundary |
| --- | --- | --- |
| P1 | Only eligible people enroll once | Demonstrated for twelve fixture subjects with distinct random tickets. A checks the subject and ticket, prevents re-binding and duplicate commitments, and serializes competing enrollments. Production needs authoritative person deduplication, entitlement expiry and IdP adapters. |
| P2 | Prove group membership without revealing the member | Demonstrated with a real Semaphore proof. B checks membership under a pre-provisioned root. It rejects a cryptographically valid proof for a different root. |
| P3 | One support per member per proposal, including races | Demonstrated for one credential per fixture subject. Two verifier processes with independent proof submissions yield one accepted insert and one duplicate. A retry through a fresh process remains a duplicate. |
| P4 | Participate in multiple proposals without a stable voting identifier | Demonstrated acceptance and distinct nullifiers for two scopes, plus distinct members on one proposal. Unlinkability is a conditional protocol property. A test of unequal outputs cannot establish it. |
| P5 | Anonymous authors and supports, including from a database reader | B's support schema and CLI envelope contain no direct personal or common member identifier. The practice round accepts member-authored plain text with a separate publication proof and spent identifier. The public proposal record has no author field. Content, shared secrets, small cohorts and privileged infrastructure can identify people. |
| P6 | Keep activity out of A and identities out of B | Separate processes, files and allowlisted fields. A receives a public commitment, B a proof. Authenticated administration and independent hosting remain pilot gates. |
| P7 | No persistent IP, fingerprints, tracking cookies, third-party analytics, precise public vote times or authenticated voter sessions | CLI has no web surface. Verify all these properties again across the browser, edge, applications, exports, providers and backups before human use. |
| P8 | Reject bad proofs, replay and trivial re-enrollment | Tests cover invalid proof points, statement and route substitution, bad encoding, forged fixture enrollment, wrong root and changed secret. Same-secret recovery preserves the spent identifier. |
| P9 | Keep cryptographic secrets on device | Real identity and proving live in the local client. Neither service receives the private secret. Future backup, client software and device storage need review. |
| P10 | Self-hosting, independent review, no blockchain dependency | Local source, lock, artifact pins, license, design decisions and tests provided. A fresh installer needs public dependencies and artifacts or an offline copy. Full provenance, deployment and independent review remain open. |
| P11 | Confidential ops and trustworthy outcomes | Privacy inventory, trust assumptions and review gates documented. Production requires minimal observable data, privacy-safe publication, independent tally checks and tested rollback protection. |
| P12 | Screen candidates before setting the agenda | Eleven verified supporters promote a candidate. Pending candidates expire after one calendar month. A separate local operator command can remove a pending candidate under a fixed reason code. Tests cover retention of support on promotion, deletion, replay and migration. |

## Product requirements for the MVP and beyond

- Anonymous proposal submission includes a title, description and supporting arguments. One-click support should show local submission status and handle a retry. Optional deadlines and immutable proposal IDs are part of acceptance.
- Browse popular or recently published proposals, search text and filter by category. Counts, ordering and response-threshold notifications use the same disclosure-approved snapshot.
- Initial categories are working conditions, remote and flexible working, institutional transparency, professional development, infrastructure and resources, administrative processes, employee welfare, and other.
- Official representatives respond through an authenticated staff surface. Statuses are open, under review, awaiting official response, accepted, rejected, in progress and implemented. Version governance rules, including required responses once the published support threshold is met.
- Moderation records the rule, decision and reason. Reviewers must be able to audit changes without a participant profile. Decide on redaction, appeals and deletion before publishing anonymous free text.
- Provide Turkish and English, keyboard and screen-reader support, mobile layout, clear language about privacy limits, and accessible progress/error feedback during browser proving.
- Later installations support multiple cryptographically isolated institutions, configurable published rules, private hosting, documented contributor workflows and integration with organizational identity providers.

The present round establishes the foundation for these features. Local proposal listing, anonymous submission, support and a bilingual test UI are implemented. Shared deployment, authenticated staff governance, appeals and official responses remain open.

The shared trial at `/` persists its catalog and support across browsers and restarts. Its open browser-profile voting rule was selected for demonstration and provides no proof of eligibility. [Trial acceptance and limits](docs/adr/0008-shared-open-trial.md)

## Secret approval round acceptance

The optional collector accepts one authorized encrypted ballot per round credential, including concurrent submissions. Independent offline trustees release one aggregate after closure. Normal web requests, the database and the open-round archive expose no individual plaintext choices. Automated tests cover invalid ballots, unregistered credentials, conflicting submissions, insufficient turnout and missing trustees. Member eligibility is established by an independently controlled registrar. [Runnable scenario](secret-ballot/README.md)
