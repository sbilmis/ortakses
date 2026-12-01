# Secret approval rounds

A round presents one fixed list of proposals. Each member may support any number of them, including none. The voter prepares a single Belenios 3.4.0 ballot on their own device. The web collector accepts the signed ciphertext at one common endpoint. It verifies the election, roster membership, signature and ballot proofs, then counts the first valid submission per credential. When voting closes, independent trustees can jointly release one total per proposal.

The interface opens in Turkish. Select English or use `/#en`. The web form accepts an **encrypted ballot file**. Keep the credential, plaintext selections and trustee keys on their respective devices. A voter can also submit the ciphertext with curl.

## Run the entire fictional trial on the voting host

On a host running the named Podman collector and the HTTPS board gateway described below, the operator can simulate the organizer, both trustees and three fictional voters on one machine. The host administrator can decrypt individual ballots or use any of the three credentials. The booth discloses this in Turkish and English throughout the round.

```sh
sh secret-ballot/host-trial.sh open
sh secret-ballot/host-trial.sh vote 1
```

Run `open` once. The command creates private files in `${XDG_DATA_HOME:-$HOME/.local/share}/ortakses/host-held-demo/demo` outside the web service and streams the public archive to the collector. The keys must remain available through tallying. The `vote` command prompts for proposal numbers and sends one encrypted ballot. Running it again as voter 1 returns `already-counted` after the first acceptance. Use `ballot 1` instead to prepare a file for upload through the booth. The trustee and voter key files stay outside the public asset tree. Only fictional selections belong in this trial.

## Open the hosted fictional trial from the organizer's Mac

Use a separate trusted Mac with a running local Docker engine, a reviewed checkout of this repository, and SSH access to the trial host. The helper simulates three voters and both trustees on the organizer's Mac. Anyone with that Mac's keys can decrypt ballots. Use independently controlled trustees and voter-generated credentials for an institutional election.

From the checkout on the organizer's Mac:

```sh
sh secret-ballot/organizer-trial.sh open YOUR_TRIAL_SSH_HOST
sh secret-ballot/organizer-trial.sh ballot 1
```

The first command builds the offline client, generates a fixed fictional round for the vegetarian cafeteria option, quiet workspace and remote work requests, and sends only `setup.bel` over SSH. It prints the public setup fingerprint. The second command asks which proposal numbers to support and prints the path of the encrypted file. Compare the fingerprint with the booth, then upload the `.ballot` file at `/secret-ballot/`. Submit the same file again to test duplicate rejection. Repeat with fictional voters 2 and 3. Using selections `1 3`, `2`, and `1` yields totals of **2, 1, 1** after closure and release. This helper keeps the original encrypted file for a retry. The collector counts the first accepted submission for each credential.

The helper keeps private material in `${XDG_DATA_HOME:-$HOME/.local/share}/ortakses-organizer/demo`. Keep this directory on the trusted device. Use only the encrypted file in the upload form. The live booth's setup state means the organizer has not opened a round. An outage has a separate error message.

The helper targets an operator-managed Podman container named `ortakses-secret-ballot`. The public Node board accepts an optional `ORTAKSES_BALLOT_PORT` or a `ballot-port` file in its private public-trial data directory. Point it at the collector's dedicated loopback port, configure the collector's `ORTAKSES_BALLOT_ORIGIN` to the public HTTPS origin and restart the board. This same-host gateway applies to a native Node listener. A Node container has its own loopback interface. Only the booth, two assets, archive, round status and ciphertext submission routes are reachable. The gateway discards client IP forwarding headers, cookies and upstream cookies. To close and publish use the operator steps below with `podman exec -i ortakses-secret-ballot` in place of `docker compose exec -T secret-ballot`. Keep both decryption-share operations on the organizer's Mac for this fictional rehearsal.

## Try a synthetic round

From the repository root, use Docker with Compose. The example below uses a POSIX shell. The first build downloads the Debian image and signed packages. The subsequent client and trustee commands run with networking disabled.

```sh
docker compose build secret-ballot
docker run --rm --network none ortakses-secret-ballot:local python3 -m unittest -v test_round

work=$(mktemp -d)
# These demonstration files belong to your local account.
offline() {
  docker run --rm -i --network none --user "$(id -u):$(id -g)" \
    -v "$work:/work" -w /work ortakses-secret-ballot:local "$@"
}
offline python3 /app/example.py /work/demo
docker compose run --rm -T secret-ballot python3 round.py init /dev/stdin --minimum 3 --host-held-demo-keys < "$work/demo/setup.bel"
docker compose up --no-build -d secret-ballot
```

Open the local board at [localhost:8091](http://localhost:8091). The collector uses a dedicated Compose volume. Initialization refuses to overwrite an existing round. For a second isolated demo, use a fresh Compose project name and a free port. Set both `BALLOT_PORT` and `BALLOT_ORIGIN` when changing the origin. Record the project name for the operator commands below.

Create three synthetic ballots. The first member supports the first and third proposals. Their private selections are fed only to the offline process.

```sh
setup_hash=$(cat "$work/demo/fingerprint.txt")
printf '1 3\n' | offline python3 /app/round.py encrypt demo/setup.bel "$setup_hash" demo/member-1.key demo/first.ballot
printf '2\n'   | offline python3 /app/round.py encrypt demo/setup.bel "$setup_hash" demo/member-2.key demo/second.ballot
printf '1\n'   | offline python3 /app/round.py encrypt demo/setup.bel "$setup_hash" demo/member-3.key demo/third.ballot
```

Use the web form to upload each `.ballot` file, or submit them from the terminal.

```sh
for file in first second third; do
  curl --fail-with-body -H 'Content-Type: application/json' \
    --data-binary "@$work/demo/$file.ballot" http://localhost:8091/api/ballot
  echo
done
```

Retrying the first submission returns HTTP 409 and `already-counted`. The public API has no running totals. On closure, the collector verifies and exports one encrypted aggregate. Download it and simulate the two independent trustees for this **fictional** round.

```sh
docker compose exec -T secret-ballot python3 round.py close
curl -fsS http://localhost:8091/round.bel -o "$work/demo/closed.bel"
closed_hash=$(offline sha256sum demo/closed.bel | cut -d' ' -f1)
for id in 1 2; do
  offline python3 /app/round.py trustee-share demo/setup.bel "$setup_hash" \
    demo/closed.bel "$closed_hash" "$id" "demo/trustee-$id/secret.key" \
    "demo/share-$id.json" --minimum 3
done
for id in 1 2; do
  docker compose exec -T secret-ballot sh -c 'umask 077; cat > "$1"' sh "/tmp/share-$id.json" < "$work/demo/share-$id.json"
done
docker compose exec -T secret-ballot python3 round.py publish /tmp/share-1.json /tmp/share-2.json
curl -fsS http://localhost:8091/api/round
```

Refresh the page. The totals are **2, 1, 1**. Download the final archive for independent verification. Give the verifier a directory containing just this archive.

```sh
mkdir "$work/audit"
curl -fsS http://localhost:8091/round.bel -o "$work/audit/round.bel"
offline belenios-tool election verify --dir /work/audit
docker compose --profile secret-ballot stop secret-ballot
```

## Prepare an independent installation

- **Organizer.** Fix the proposals, publication minimum, round identifier and trustee order ahead of voting. Create the identifier with `belenios-tool setup generate-token`. To use existing OrtakSes proposals, save the board’s public `GET /api/board` JSON and run `python3 round.py questions catalog.json questions.json` inside the ballot image. Only published proposal titles enter the new template. Review wording in both languages before freezing it. Later additions belong to another round.
- **Each voter.** With the independent offline client, run `python3 round.py member-key UUID member.key`. It writes a fresh secret to a new local file and prints the public credential. Enroll only the public part with the registrar. Always generate a new key per round. The collector never needs the voter’s name or secret.
- **Registrar.** Check eligibility through the institution’s own membership process. Register exactly one distinct public key per eligible person for the entire round. Give the organizer a JSON array of public keys without names or institutional IDs. Verify that its key set matches the published setup. Protect roster integrity and freeze it for the round. An institutional login adapter and a one-person register across identity providers are not included. Issue no replacement credential during a round.
- **Each trustee.** On a separately controlled device, run `belenios-tool setup generate-trustee-key --group Ed25519` in an empty private directory. Send the organizer just the `.pubkey` file. This profile requires two or more distinct keys and every trustee’s cooperation. Agree on the key order for trustee IDs starting at one. Loss of any required private key prevents decryption.
- **Organizer.** Run `python3 round.py prepare UUID questions.json public-credentials.json setup.bel trustee1.pubkey trustee2.pubkey`. Send only `setup.bel` to the collector. Independently distribute the returned SHA-256 fingerprint, reviewed option order, minimum and expected trustee public keys. Have members check the fingerprint in the offline client and trustees check their inclusion. The fingerprint on the website is a convenience for comparison.
- **Collector.** Initialize the volume using the agreed minimum. Bind the service to loopback behind a reviewed HTTPS proxy and set `BALLOT_ORIGIN` to the exact origin without a trailing slash. The collector needs the public archive and its own durable database. Keep private keys, the roster of people and credential-delivery records away from the host. Stop accepting ballots with the local `close` command. There is no HTTP administrative endpoint.
- **Trustees and independent observers.** Agree on **one** closing archive and its digest through an independent channel, reconcile submitted ballots with that archive, and check that it descends from the agreed setup. Each trustee runs `trustee-share` offline against those two digests and the pre-agreed minimum. Submit only the resulting share. Signing off on a second subset for the same round can reveal choices by differencing. The demo computes its digest locally because all roles are synthetic.
- **Publication.** Supply the public shares with the local `publish` command. Belenios verifies the final archive before totals become visible. Below the minimum, the collector closes the round permanently without releasing an encrypted tally or results through the service. Each new round uses a new ID, roster, trustee keys and volume. Restore the entire database consistently. Rolling back to an older backup can reopen spent credentials.

## What the host can learn

The collector sees participation, a round-specific public credential, signed encrypted ballots and eventually the published totals. Its network infrastructure can see IPs and request times. A registrar that keeps a mapping can identify which credential belongs to a member. An observer still needs the decryption capability or other evidence to learn that member’s choices. A common endpoint and a ballot covering every option avoid revealing choices through proposal-specific requests.

Secrecy assumes a trustworthy, independently obtained offline client and at least one honest, uncompromised all-required trustee. Hosting operators can censor ballots or present conflicting archives. Independent verification, checking inclusion, and agreeing on a single closing digest matter. Unanimous outcomes, known votes or very small groups can expose individuals even after an aggregate release. Ballots are potentially transferable receipts. This integration has local regression coverage and has not had an independent security review. Use fictional inputs pending that review. [Belenios protocol](https://www.belenios.net/howitworks.html) · [Upstream release](https://www.belenios.net/software.html)
