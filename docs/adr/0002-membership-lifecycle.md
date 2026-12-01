# ADR 0002 · Frozen cohorts and lost credentials

Accepted for the local experiment, 2026-12-01. Semaphore assigns nullifiers to secrets. Giving the same person a fresh secret allows a different nullifier even after the old commitment is revoked.

A maps one eligible synthetic subject to one immutable commitment and enforces commitment uniqueness. The entire group must enroll before it can seal. A repeated enrollment with the same ticket and commitment is idempotent. Another secret is refused. B pins the approved root once. The synthetic cohort is fixed until the experiment ends.

Local recovery of the same secret preserves all scoped nullifiers. A lost secret without a participant-held backup means losing the ability to submit for this round. A stolen or shared secret lets another holder act. Administrative escrow would give the custodian the ability to identify supports. The demo keeps no backup and offers no recovery administrator.

For future rounds, expire cohorts in common windows and refuse new-key participation in every proposal open to the old key. Make the cutoff and immutable proposal set explicit at acceptance. A issues on a pre-agreed membership calendar. B checks closed windows and proposal eligibility locally, without sending proposal identifiers or participation events back to A. Carrying an open proposal to a new credential epoch is a duplicate-vote risk. Immediate revocation would require either suspension or a reviewed common-root update design that preserves prior spends and resists membership timing attacks. Evaluate usability of encrypted participant-held backup, appeals and the emergency stop with staff representatives. These are proposals for review.
