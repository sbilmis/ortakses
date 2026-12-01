"""Create disposable synthetic participant and trustee files for a local demonstration."""
import json
import os
from pathlib import Path
import sys

import round as r


def create_example(directory):
    directory.mkdir(mode=0o700)
    uuid = r.tool(directory, "setup", "generate-token").decode()
    public_keys = []
    for i in range(1, 4):
        public_keys.append(r.member_key(uuid, directory / f"member-{i}.key"))
    roster = directory / "public-credentials.json"
    roster.write_text(json.dumps(sorted(public_keys)))
    trustees = []
    for i in range(1, 3):
        folder = directory / f"trustee-{i}"
        folder.mkdir()
        r.tool(folder, "setup", "generate-trustee-key", "--group", "Ed25519")
        next(folder.glob("*.privkey")).rename(folder / "secret.key")
        trustees.append(next(folder.glob("*.pubkey")))
    digest = r.prepare(uuid, r.HERE / "questions.json", roster, trustees, directory / "setup.bel")
    (directory / "fingerprint.txt").write_text(digest + "\n")


if __name__ == "__main__":
    os.umask(0o077)
    if len(sys.argv) != 2:
        sys.exit("Usage: python3 example.py NEW_DEMO_DIRECTORY")
    create_example(Path(sys.argv[1]))
