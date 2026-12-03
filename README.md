# OrtakSes

## Share the idea

For a shared one-click trial, start the native public listener with `--public-trial --one-click`, or select it with a `one-click` marker in the public data directory and disable the `concept-only` marker. The main page starts with zero supports in a dedicated `one-click.sqlite`. The Demo tab at `/demo/` runs the standalone example. Votes and drafts on the demo stay in the tab. A shared support is encrypted by the browser and opened by the voting host for counting. Each browser profile can contribute one active support per request, withdraw it with **Desteği geri al**, and support again while it retains its local ticket. Promoted proposals stay on the agenda after withdrawals. Live totals allow timing inferences. [One-click trial design](docs/adr/0014-one-click-board.md)

Open [the concept page](concept/index.html) in a browser, or copy the entire `concept/` directory to a static website. It contains its own HTML, CSS and JavaScript. Turkish is the default and `#en` selects English. Support clicks and new candidate text exist only in the current tab. All initial counts are fictional. Refresh restores the examples.

On the existing native loopback host, `--concept-only` selects the same page. A `concept-only` marker in the public data directory also selects it on restart for a `--public-trial` deployment. The static handler serves three files and closes the shared vote, candidate and ballot APIs. Data from earlier backend trials remains in the SQLite files and container volume. A normal shutdown preserves those files. Restart the host services to restore access. The local moderation command and its reason codes apply to a shared deployment. A concept visitor's text is visible only in their own tab.



OrtakSes is an open-source project for employees to raise and support collective proposals anonymously. The current deliverable is a local cryptographic proof of concept. Twelve synthetic members can enroll, prove eligibility, submit anonymous proposals and support proposals without sending a member identifier to the participation service.

**Phase 1 is runnable locally.** A trusted local harness simulates ticket delivery, independent clients and operator provisioning on one machine. Use synthetic data only. Live identity providers, published aggregate results, authenticated staff moderation, a shared employee-facing browser interface and independently operated services belong to later phases.

## Secret ballots

Self-hosters can run a separate encrypted approval round with the included `secret-ballot` Compose service. Members can support multiple proposals on one ballot, prepared on their own device. Belenios verifies the encrypted ballot. The collector enforces one accepted submission per round credential and publishes totals only after closure and independent trustee decryption. Try the complete synthetic example, including duplicate rejection and an independently verified tally. [Secret-ballot quickstart](secret-ballot/README.md)

## Try it in a browser

Open the board link to see the current proposals, candidates and their support counts. Click **Support**, reload, then open the same link from another browser profile. Both see the same count. A second support from the original profile is a duplicate. Candidates become proposals at eleven supporters. This open trial uses one action key per proposal in the browser profile. Clearing site data or using a new profile allows another vote. Use fictional requests.

For the isolated cryptographic rehearsal open `/practice.html`. Its twelve synthetic identities, simulation controls and votes stay inside that tab. [Test cases](docs/practice.md) · [Shared trial design](docs/adr/0008-shared-open-trial.md)

## Host the shared trial with Docker

Run the Node service and keep its data volume. Copying only the HTML to a web host cannot persist or serve shared counts.

```sh
docker compose up --build -d
docker compose port practice 8080
```

Open `http://localhost:8080` with default settings. `PRACTICE_PORT` changes the loopback host port. The non-root container stores its board in the named `board-data` volume mounted at `/var/lib/ortakses`. Ordinary `docker compose down` preserves it. Keep the same Compose project name and volume for upgrades and backups. Removing the volume erases the board. For a website, route the board and its same-origin API through the private service, configure `PRACTICE_PUBLIC_HOST` to the exact external host (including a nonstandard port), and review proxy logs. The application checks Host and Origin and uses no tracking cookies. Docker documents a same-LAN exposure for localhost-published ports on Engine versions before 28.0.0. [Docker port publishing](https://docs.docker.com/engine/network/port-publishing/)

For native hosting, build with `npm run artifacts` and `npm run practice:build`, then run `npm run practice:serve`. Set `ORTAKSES_DATA_DIR` to a persistent private directory. Its default is `~/.local/share/ortakses/shared-trial`. The server initializes the starter candidates once per new board and prints its loopback port. The build context excludes personal fixtures and database files. The first Docker build fetches pinned dependencies and hash-checked proving artifacts.

For an unlisted fictional trial, use a dedicated loopback origin. For example, set `PRACTICE_PUBLIC_HOST=trial.example.org` and `ORTAKSES_PUBLIC_PORT=18432`, then run `npm run practice:serve -- --public-trial`. Route that exact HTTPS hostname to the selected loopback port. This mode accepts candidate submissions from its configured HTTPS origin and disables direct support voting. The public catalog omits legacy support counts. Its chart reads the encrypted collector’s final totals once released. Set the optional loopback collector port to add a secret ballot booth. Its setup screen stays closed until the organizer supplies the public election archive. [Open a fictional round from a separate organizer device](secret-ballot/README.md#open-the-hosted-fictional-trial-from-the-organizers-mac). Its database defaults to `~/.local/share/ortakses/public-trial/public-trial.sqlite`. Use `ORTAKSES_PUBLIC_DATA_DIR` to choose the public trial's storage directory. On a Cloudflare deployment, keep the connector credential outside the repository and check the public page for edge-injected scripts. [Cloudflare Tunnel setup](https://developers.cloudflare.com/tunnel/get-started/)

## Run the CLI locally

Use Node.js 24.12 or newer in the declared range and npm. The verified environment was Node 26.13.1 and npm 11.20.0 on macOS ARM64. Run from the repository root.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run artifacts
npm test
npm run demo
```

The first two commands install the locked dependencies and obtain two public proving artifacts totaling about 3.5 MiB. If the files already exist, the artifact command verifies them locally. A digest mismatch stops the run. Demo and tests can then run offline. They require no Docker, database daemon, wallet, account, external identity provider or listening port.

A successful demo prints the following.

```text
Twelve synthetic members enrolled. Two concurrent submissions counted once.
The same member supported a second proposal with a distinct nullifier.
```

Every run generates fresh client secrets and isolated temporary databases. Normal completion removes the fixture files. A second run starts a new experiment. State remains durable across verifier processes within a run.

## What the tests establish

The tests exercise real Semaphore proofs, both service executables and SQLite. They cover enrollment tickets, concurrent first registration, one key per subject, two independently generated proofs racing on one proposal, support for a second proposal, independent members, replay after restart, invalid and unauthorized proofs, same-secret recovery, refused re-enrollment, schema inspection, the eleventh support, calendar expiry, moderator decisions and retained duplicate protection. Key bytes used for proving are checked against pinned digests. See the [executable tests](test/participation.test.mjs) and [project requirements](REQUIREMENTS.md).

B stores the approved root, public board content, publication spends, proposal-scoped support records and limited candidate decision records. A holds the synthetic subject-to-commitment mapping. The protocol aims to hide which member generated a proof within the common group. Unequal nullifiers in a test do not prove unlinkability. Endpoints, collusion, proposal content, traffic and timing can identify an employee. A privileged writer can alter the PoC's totals. The threat model explains where each guarantee ends. [Threat model](THREAT_MODEL.md)

## Repository guide

| Path | Purpose |
| --- | --- |
| [Technology comparison](docs/research/technology-comparison.md) | Release and audit evidence, alternatives, dependency review and artifact pins |
| [Architecture](ARCHITECTURE.md) · [Decision records](docs/adr/) | Trust boundaries, public transcript, credential lifecycle and result-publication decisions |
| [Requirements](REQUIREMENTS.md) · [Roadmap](ROADMAP.md) | Acceptance evidence, MVP functionality and decisions blocking a real pilot |
| [Privacy](PRIVACY.md) · [Security](SECURITY.md) | Operational data inventory, residual risks, private reporting and release gates |
| [Eligibility](bin/eligibility.mjs) · [Participation](bin/participation.mjs) · [Client](src/client.mjs) | Service entry points and client-side proof generation |
| [Agent instructions](AGENTS.md) · [Changelog](CHANGELOG.md) | Engineering constraints and changes for future contributors |

Original OrtakSes source is licensed under AGPL-3.0-only. Dependencies retain their own licenses. [License](LICENSE)
