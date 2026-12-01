# Roadmap

| Phase | Deliverable | Exit evidence |
| --- | --- | --- |
| 0 · Research and architecture | Initial comparison, threat model, data flow, operations inventory and decision records complete for the initial design. | Revisit the candidate and assumptions when a pilot's governance, electorate or coercion risks change. |
| 1 · Cryptographic PoC | Local synthetic membership, actions bound to proposals, concurrent duplicate prevention, separate stores, negative and privacy-schema tests implemented. | Re-run the README commands and inspect the proof and persistence boundaries. Independent cryptographic/operational assurance is outstanding. |
| 2 · MVP | Anonymous content submission, privacy-reviewed publication, bilingual board, categories/search, moderation, official responses, governance statuses, deadlines, PostgreSQL and private Compose deployment. | Synthetic end-to-end tests from published client to independent operators' databases, including simultaneous votes at closing, mobile proving, accessibility and surfacing only approved aggregates. |
| 3 · Hardening | Review client distribution, artifact provenance, issuer integrity, abuse controls, result evidence, data protection, backups and infrastructure capture. | Independent review and fixes, documented participant notice, reproducible release build, synthetic leak/restore drills, and an explicitly authorized pilot. |
| 4 · General-purpose platform | Separate institution domains and groups, configurable governance, mature i18n/accessibility, contributors' guide and LDAP/OIDC/SAML/email adapters. | Cross-institution isolation tests, documented release and security response process, self-hosting instructions verified by an independent operator. |

## Next decisions in order

1. **Registrar and independent reviewers** establish the one-person entitlement source, cohort size, enrollment window, admission audit, root signatures, witness distribution and split-view detection. Specify loss, suspension, expiration and replacement with overlapping proposals. Test two successive rounds and emergency closure.
2. **Client maintainers and a cryptographic reviewer** reproduce the circuit/WASM and ceremony artifacts, independently verify build outputs, and prototype an independently verified client on representative mobile hardware. Measure proving time, memory, background-tab interruption and accessibility with synthetic accounts.
3. **Privacy reviewer and governance representatives** select a disclosure rule for the smallest realistic population. Evaluate known supporters, threshold-triggered responses, filtering and ranking. Decide what independent observers must retain to detect manipulated totals and how omissions can be challenged.
4. **Backend maintainers** implement one MVP slice end to end with the agreed policies. Cover anonymous submission, support, a delayed aggregate and an official response. Exercise PostgreSQL uniqueness, deadline races, stale roots, retries, backups and signed batch reconciliation.
5. **Independent operators and the project owner** review proxy, host, provider and backup settings and data protection responsibilities. Authorize any external integration, human trial, repository publication or public deployment separately.

No dates or decisions about a real institution have been assumed.
