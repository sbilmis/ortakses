# Security status and review

The shared trial accepts browser-generated keys in its own SQLite database. Keep production voter data and institutional verifier databases separate from this service. Back up the shared trial volume if its results need to survive a host failure. [Shared trial boundaries](docs/adr/0008-shared-open-trial.md)

This checkout is suitable for experiments with synthetic inputs. Its local command interface assumes an operator controls the host, files, initialization and ticket delivery. Giving an employee access to that operating-system account would give them administrative powers. Keep the fixture commands off network-facing endpoints.

## Security reporting

Contact the repository owner through a private channel with the affected version, preconditions, impact and a synthetic regression case. Omit secrets, identifying payloads, raw institutional logs and real ballots. A public release requires a monitored private disclosure channel, a response owner and a supported-version policy. Avoid public issue reports with participant data.

## Dependency and setup review

Use the committed lock, install with scripts disabled and verify the pinned artifact bytes before proving. Inspect license, source, provenance and advisories on every upgrade. The digest and key checks, audit version, transitive overrides and unresolved setup validation are recorded in the [research report](docs/research/technology-comparison.md). A zero-advisory result describes one registry check on one date.

For independent review, export the depth-4 verification key with the locked local tool. Compare all fields with the SDK's bundled key, selecting element 3 of its vk_delta_2 and IC arrays, which are indexed by depth minus one. The following writes only to a temporary directory.

```sh
review_dir=$(mktemp -d)
./node_modules/.bin/snarkjs zkey export verificationkey .artifacts/semaphore-4.zkey "$review_dir/key.json"
node --input-type=module - "$review_dir/key.json" <<'JS'
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
const read = path => JSON.parse(readFileSync(path, "utf8"))
const keys = read("node_modules/@semaphore-protocol/proof/src/verification-keys.json")
assert.deepEqual(read(process.argv[2]), { ...keys, vk_delta_2: keys.vk_delta_2[3], IC: keys.IC[3] })
JS
```

On Node 26.13.1 the ten integration tests also passed with network permission withheld from Node. The test runner and cryptography dependencies require child processes, worker threads and filesystem access. This checks the normal offline execution path and does not sandbox hostile subprocesses.

```sh
NODE_OPTIONS='--permission --allow-fs-read=* --allow-fs-write=* --allow-child-process --allow-worker' node --test test/*.test.mjs
```

The release review should independently rebuild the client and circuit material, validate the ceremony transcript and verify the exact code shipped to participants. The trusted setup needs the required honest contributions and destruction of secret randomness. Test artifact revocation, pinned signing-key rotation and rollback. Distribute the verification anchor independently of the service that supplies the client.

## Pilot gates

- Independent operators and reviewers agree on the adversaries, eligible population, common root, software trust chain, support semantics, suspension conditions and evidence required to resolve a dispute.
- A review covers actual enrollment deduplication, stolen/lost/shared credentials, roster batching and expiry. The test tickets are an authentication fixture only.
- A deployment rehearsal exercises concurrent support, closure, crashed writes, restore and a hostile privileged database writer. An independent party verifies results and documents residual omission risks.
- Privacy reviewers inspect the browser, proxy, runtime, database, provider, error handling and backups using a synthetic traffic transcript. Participants receive an understandable account of endpoint and network exposure.
- An external review examines the application, exact upstream revisions and operational assumptions. The owner approves any human pilot, external integration, public repository or deployment separately.

For suspected roster corruption, client compromise or tally rollback, suspend acceptance and publication. Preserve approved aggregate or administrative evidence under independent control. Avoid collecting per-user traffic to reconstruct events. Document the affected round, withdrawal of the compromised client or root, participant notice and restart decision. Resetting membership or spent state can silently grant a second vote.
