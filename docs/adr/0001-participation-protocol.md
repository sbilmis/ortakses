# ADR 0001 · Off-chain Semaphore and separate service boundaries

Accepted for the local experiment, 2026-12-01. The issuer needs a durable way to distinguish people, while the participation service must verify eligibility and deduplicate without receiving a person key.

Use established Semaphore V4 identity, group and proof libraries. The client alone generates its secret. Pin one approved root and circuit depth at B. Use canonical action-specific scopes and bind support to the exact proposal definition. Persist only the proposal and spent nullifier. A private database provides the atomic uniqueness constraint. This requires no ledger, gas, wallets or contract deployment.

Decidim and Fider couple ordinary proposal support to accounts. Blind tokens hide issuance but require a separate design for per-proposal quotas. Belenios and Helios address encrypted electoral choices. Revisit those alternatives if secret ballots, stronger issuer blindness or public election verification become requirements. This selection trades a manageable enrollment model for setup, client-integrity and honest-issuer assumptions. [Comparison](../research/technology-comparison.md)

SQLite and Node ESM keep the executable experiment small. PostgreSQL, separate operating principals and an independently distributable client are candidates for the next stage. Test the same invariants against the actual production stack before adopting it.
