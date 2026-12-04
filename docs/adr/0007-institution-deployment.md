# ADR 0007 · One installation per institution

Proposed for the first shared pilot. The Docker Compose package in this checkout serves the disposable synthetic rehearsal. Its browser worker plays every role and its tally belongs to one tab. The following deployment model describes the services that still need to be built.

## Employee experience

An employee receives the same board link as their colleagues. To enroll, they visit a separate registrar and sign in through the institution's identity provider. Start the pilot with one OIDC adapter backed by an authoritative staff roster. The registrar must map aliases to one eligible person and admit one locally generated identity commitment. The employee keeps the private secret on their device. At the end of enrollment a common approved membership snapshot is made available to every client. The board never redirects an employee to the identity provider to cast a vote.

On the shared board, an employee can submit a candidate or support an existing item. Their device produces a fresh proof for that action. The participation service checks the approved group, the proposal and the proof, and atomically records the proposal-scoped spent identifier. A second device using the same credential cannot add another support to that proposal. Forwarding the board link to an outsider gives them no credential. The test controls and synthetic identities belong to the rehearsal distribution only.

All employees see the same published board, including across restarts. Under the current governance rule the eleventh distinct support promotes a candidate and an unsuccessful candidate expires after its last eligible UTC day. A scheduler on the participation side must apply expiration even without visitors. Stage transitions, rankings, counts and notifications are published together on a privacy-reviewed schedule. Establish a bounded voting or reporting window before launching a board with open-ended proposals. Exact live counts and instant promotions can reveal the decisive voter. Moderators can remove a pending candidate under a published rule with a recorded reason. Representatives can post an official response through a separate staff interface. Neither role needs access to the registrar's membership table.

## What another company provisions

Every company should be able to install the same reviewed release. Start with a dedicated installation per institution. A company or its chosen service provider may operate the board. Employees must be able to identify who controls enrollment, voting, software distribution and backups. A common administrator for both services weakens the promised separation.

| Provision once per institution | Who controls it |
| --- | --- |
| Eligibility origin, identity-provider client, authoritative eligibility rule, one-person enrollment database | Registrar. Keep SSO tokens, identity-provider secrets and staff identifiers here. |
| Board origin, dedicated participation database, separate admin credentials, backup keys and staff origin | Independent participation operator. No per-vote calls to the registrar. Use separate infrastructure accounts and avoid shared request logs. |
| Unique permanent institution and deployment IDs, approved signed cohort root and verification parameters | Provisioning trustees. The client and verifier independently validate the same public manifest. Each institution uses its own group and participant secrets. |
| Public name, language, categories, starter proposals, response rules and moderation policy | Local governance body. Bind immutable proposal IDs and content to the approved configuration and version policy changes. Keep private configuration outside the image and repository. |

Provision new identities and IDs for a **new** installation. A restart, update, domain change or restore of an **existing** installation must preserve its IDs, open proposal definitions, authorized roots and spent identifiers. A scope reset could let someone vote twice. New-key replacement while an earlier proposal is open also needs a reviewed policy. A mistrusted database restore requires reconciliation before voting resumes.

The fixture currently hard-codes its deployment and institution IDs, publication window, cohort depth and practice governance. Copying the Compose stack today does not provision separate cryptographic institutions. Implement manifest provisioning, key pinning and an issuer adapter before offering a real installation. Size the cohort and obtain reviewed proving artifacts for the intended population. The current depth-four fixture has room for at most sixteen members.

Compose can package each future service for its own operator. A single host and its Docker administrator can inspect every container, volume and secret on that host. For separate control, deploy the registrar and board on different hosts or infrastructure accounts with separate administrative access. Shared hosting with many institutions in one database would introduce additional routing, authorization and correlation risks. Revisit that design only when dedicated installations have been tested in operation.

## First production milestone

Build a shared, synthetic vertical slice with a registrar API, persistent participation API, browser client and a published aggregate. Run two fictitious institutions from one release with overlapping local proposal numbers. Have two devices in the first institution support the same proposal and observe the same released total. Retry across concurrent submissions and restarts. Present an institution A proof to B and require rejection for both voting and publication. Also test two distinct institution scopes with a deliberately reused test secret and pinned test root so a test cannot pass solely because the roots differ.

Before a human pilot, test loss, revocation and restore without resetting votes, delayed publication across every surface, and moderator accountability. Inspect actual proxy, DNS, host, monitoring and backup retention. Review client distribution, cryptography, tally integrity and privacy independently. A legitimate proof cannot by itself prevent a malicious operator from changing a result or a network observer from seeing visits. [Threat model](../../THREAT_MODEL.md) · [Disclosure policy](../../PRIVACY.md)

The current promotion threshold is ten supports. [Threshold change](0016-ten-supports.md)
