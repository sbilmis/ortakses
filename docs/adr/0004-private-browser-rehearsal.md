# ADR 0004 · Run the manual test round on the tester's device

Accepted for the synthetic rehearsal, 2026-12-01. A remote tester needs to exercise issuance, duplicates, cross-proposal support and an ineligible vote without gaining access to backend operator commands.

Serve a static client over private HTTPS. At startup a browser worker creates an eight-member cohort, checks the proving artifacts, and initializes separate in-memory issuer and voter databases. The CLI and browser share the enrollment rules, proposal transcript, proof-generation code, verifier policy and unique-key SQL. The browser uses sql.js and a synthetic ticket adapter. Each support attempt builds and verifies a real proof and reads the resulting count from SQLite.

A tab is one complete experiment. Reloading discards the credential and both databases together. Counts and scoped identifiers may be visible immediately inside this disposable test. A shared institutional tally still requires the independently operated services and publication policy from the preceding decisions. A person controlling the tab can inspect or modify every role. The delivery server and tailnet can observe visits, and a malicious build can compromise the client. [Manual acceptance test](../practice.md)

The candidate promotion experiment later expanded the synthetic roster to twelve. [Candidate review](0006-candidate-review.md)
