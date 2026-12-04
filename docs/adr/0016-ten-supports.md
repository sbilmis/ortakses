# ADR 0016 · Promote candidates at ten supports

The tenth active support moves a candidate into Proposals. A later withdrawal changes the count and the proposal keeps its place. This governance rule applies to the verified board, the one-click trial and the standalone demo. Each deployment mode retains its own eligibility and duplicate-prevention rules.

On upgrade from board version 2 to 3, the verifier promotes existing candidates with at least ten supports through their last eligible UTC day. It updates the stage and database version under the same write lock, preserving proposal IDs and support rows. Candidates past their deadline follow the existing expiration policy. Starter proposals can appear on the agenda with zero supports. The equal-rights proposal uses a new ID in the public trial.
