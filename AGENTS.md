# OrtakSes engineering instructions

Read README.md, ARCHITECTURE.md, THREAT_MODEL.md, PRIVACY.md and the decision records before changing enrollment, scopes, telemetry, publication or storage. Use REQUIREMENTS.md and ROADMAP.md to distinguish tested behavior from design work. Preserve the deployment owner's local development and artifact-viewing instructions.

Write Turkish interface copy without circumflex accents. Preserve standard Turkish letters such as ç, ğ, ı, İ, ö, ş and ü.

## Engineering invariants

- Use synthetic members, credentials and proposals. Keep private keys, ticket values, institution identifiers, live records, databases and local service configuration out of Git. Keep public dependencies and upstream research attributable.
- Treat the client, registrar and participation verifier as separate principals. A receives eligibility and commitment data only. B accepts the canonical anonymous envelope only. Keep IdP tokens, subject IDs, commitments, ticket digests, authentication cookies and common tracking IDs out of the participation service.
- Use published, pinned libraries and circuit artifacts. Never implement a cryptographic primitive. Check the exact bytes handed to the prover. Recheck artifact origin, ceremony evidence, SDK verification keys, license implications and advisory changes on upgrades. Preserve source for review.
- Derive scopes and messages from immutable, independently validated public definitions. A group root, date, release, choice or credential epoch must not create an extra vote on an existing proposal. Validate canonical numbers, proof shape, root, depth, message and scope before accepting the proof. Keep the database uniqueness constraint at the write boundary.
- Protect the one-subject/one-commitment invariant through concurrent issuance, replay, credential loss, suspension and restore. The fixture's random tickets simulate enrollment. Do not expose its operator commands or automatic cohort setup through an API.
- Keep logs free of individual requests, credentials, proofs, IPs, exact vote times and browser identifiers. Check proxy defaults and exceptional paths as well as application code. Limit ordinary output to non-identifying status. Never add analytics, fingerprinting, external fonts, personalized caches or cross-service sessions.
- Any change in trust assumptions, cryptographic domains, release thresholds, retention or recovery policy needs a decision record, updated threat analysis and a regression test. Claims about anonymity should name the observer, the information available and the assumptions.
- Run the clean-install procedure after lockfile changes. Run npm run artifacts, npm test and npm run demo. Preserve cross-process race tests, independent-proof checks, negative cases and storage schema inspection. Update CHANGELOG.md and evidence when behavior changes.

## Workspace and release boundaries

Keep work local unless the owner authorizes an external service or release. Do not publish code or deploy publicly without explicit approval. The private server hosts a persistent open trial and the isolated cryptographic rehearsal. Keep open browser-profile votes in their own trial database. Operator commands and practice simulation controls must stay off the shared write API. Rebuild it with npm run practice:build after changing shared voting code. For future private browser services, inspect existing configuration, detect the actual port and prefer direct private tailnet access where exposure on other interfaces is acceptable. Sensitive services require loopback plus a private Tailscale Serve proxy if remote viewing is needed. Preserve authentication and host validation, never use Funnel, and avoid unnecessary persistent services.

Report the listener, verified local and remote connectivity, untested alternatives and process lifetime whenever a preview is started. For static artifacts, give the absolute path and host for Rex Quick Look or Command-click. Keep related assets together. Do not start a server, stage artifacts or use graphical open solely for viewing during remote work.
