"""OrtakSes secret approval round. All election cryptography is performed by Belenios."""
import argparse
import contextlib
import hashlib
import io
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tarfile
import tempfile
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
MAX_BALLOT = 2 * 1024 * 1024


class Refused(ValueError):
    pass


def tool(directory, *args, data=b""):
    result = subprocess.run(["belenios-tool", *args], cwd=directory, input=data,
                            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=90)
    if result.returncode:
        raise Refused("Belenios rejected the operation. Check the election, credential or trustee files.")
    return result.stdout.rstrip(b"\n")


@contextlib.contextmanager
def scratch(archive=None):
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp)
        if archive is not None:
            (path / "round.bel").write_bytes(archive)
        yield path


def fingerprint(data):
    return hashlib.sha256(data).hexdigest()


def member_key(uuid, output):
    # The person's local tool generates the secret. Only the public key goes to the registrar.
    with scratch() as path:
        tool(path, "setup", "generate-credentials", "--uuid", uuid, "--group", "Ed25519", "--count", "1")
        private = json.loads(next(path.glob("*.privcreds")).read_bytes())
        public = json.loads(next(path.glob("*.pubcreds")).read_bytes())
        with output.open("x", encoding="utf-8") as f:
            f.write(next(iter(private.values())) + "\n")
        return public[0].split(",")[0]


def export_questions(catalog, output):
    items = json.loads(catalog.read_bytes())["catalog"]
    titles = [item.get("titleTr") or item["title"] for item in items if item["stage"] == "proposal"]
    if not 1 <= len(titles) <= 32 or len(set(titles)) != len(titles):
        raise Refused("Select 1 to 32 distinct published proposal titles before opening the round.")
    template = json.loads((HERE / "questions.json").read_bytes())
    template["description"] = "OrtakSes"
    template["questions"][0].update(answers=titles, max=len(titles))
    with output.open("x", encoding="utf-8") as f:
        json.dump(template, f, ensure_ascii=False, indent=2)


def event_data(archive, kind):
    with tarfile.open(fileobj=io.BytesIO(archive), mode="r:") as tar:
        def payload(key):
            return json.load(tar.extractfile(key + ".data.json"))
        for item in tar.getmembers():
            if item.name.endswith(".event.json"):
                event = json.load(tar.extractfile(item))
                if event["type"] == kind:
                    if kind == "Setup":
                        setup = payload(event["payload"])
                        return [payload(setup[key]) for key in ("election", "trustees", "credentials")]
                    return payload(event["payload"])
    raise Refused("Missing election event.")


def inspect_setup(archive):
    with scratch(archive) as path:
        tool(path, "election", "verify")
    with tarfile.open(fileobj=io.BytesIO(archive), mode="r:") as tar:
        if sum(member.name.endswith(".event.json") for member in tar.getmembers()) != 1:
            raise Refused("Use the initial setup archive, before any votes.")
    election, trustees, credentials = event_data(archive, "Setup")
    if len(trustees) < 2 or any(kind != "Single" for kind, key in trustees):
        raise Refused("This profile requires two or more independent all-required trustees.")
    if len({key["public_key"] for kind, key in trustees}) != len(trustees):
        raise Refused("Each trustee needs a different key.")
    if any("," in cred for cred in credentials):
        raise Refused("Use anonymous, unweighted public credentials.")
    questions = election["questions"]
    if len(questions) != 1:
        raise Refused("Use one approval question.")
    q = questions[0]
    options = q.get("answers", [])
    if (not 1 <= len(options) <= 32 or len(set(options)) != len(options)
            or q.get("min") != 0 or q.get("max") != len(options) or q.get("blank")
            or q.get("type", "Homomorphic") != "Homomorphic"):
        raise Refused("Choose between zero and all proposals on one homomorphic question (up to 32).")
    return {"name": election["name"], "question": q["question"], "options": options,
            "fingerprint": fingerprint(archive)}, len(credentials)


def prepare(uuid, template, credentials, trustee_files, output):
    # Only the registrar's public roster and trustees' public keys enter setup.
    with scratch() as path:
        (path / "public_keys.jsons").write_bytes(b"\n".join(p.read_bytes().strip() for p in trustee_files) + b"\n")
        publics = sorted(json.loads(credentials.read_bytes()))
        # The upstream CA export can include ,weight,login. Refuse weights and
        # strip labels on the CA side using its public-only export instructions.
        if any("," in key for key in publics):
            raise Refused("The registrar must export public keys without weights or voter labels.")
        (path / "public_creds.json").write_text(json.dumps(publics))
        tool(path, "setup", "make-trustees")
        tool(path, "setup", "make-election", "--uuid", uuid, "--group", "Ed25519",
             "--template", str(template.resolve()))
        tool(path, "archive", "init")
        data = next(path.glob("*.bel")).read_bytes()
        inspect_setup(data)
        with output.open("xb") as f:
            f.write(data)
    return fingerprint(data)


def encrypt(setup, expected_hash, credential, selections, output):
    archive = setup.read_bytes()
    if fingerprint(archive) != expected_hash:
        raise Refused("Setup fingerprint differs from the independently supplied fingerprint.")
    info, _ = inspect_setup(archive)
    options = info["options"]
    if selections is None:
        for n, label in enumerate(options, 1):
            print(f"{n}. {label}", file=sys.stderr)
        selections = input("Proposal numbers separated by spaces (Enter for none): ")
    picked = {int(x) for x in selections.split()}
    if not picked <= set(range(1, len(options) + 1)):
        raise Refused("A selection is outside this ballot.")
    with scratch(archive) as path:
        choices = path / "choices"
        choices.write_text(json.dumps([[int(n in picked) for n in range(1, len(options) + 1)]]))
        ballot = tool(path, "election", "generate-ballot", "--privcred", str(credential.resolve()),
                      "--choice", str(choices))
        with output.open("xb") as f:
            f.write(ballot)


@contextlib.contextmanager
def database():
    root = Path(os.environ.get("ORTAKSES_ROUND_DIR", "/round"))
    with contextlib.closing(sqlite3.connect(root / "round.sqlite", timeout=30)) as db:
        db.row_factory = sqlite3.Row
        with db:
            yield db


def initialize(setup, minimum, *, host_held_demo_keys=False):
    archive = setup.read_bytes()
    info, voters = inspect_setup(archive)
    if host_held_demo_keys:
        info["hostHeldDemoKeys"] = True
    if not 2 <= minimum <= voters:
        raise Refused("Minimum publication size must be between two and the roster size.")
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("CREATE TABLE IF NOT EXISTS election (id INTEGER PRIMARY KEY CHECK(id=1), "
                   "setup BLOB NOT NULL, info TEXT NOT NULL, minimum INTEGER NOT NULL, phase TEXT NOT NULL, archive BLOB, totals TEXT)")
        if db.execute("SELECT id FROM election").fetchone():
            raise Refused("This storage already holds a round. Use a fresh volume for a new election.")
        db.execute("CREATE TABLE ballots (credential TEXT PRIMARY KEY, ciphertext BLOB NOT NULL) WITHOUT ROWID")
        db.execute("INSERT INTO election VALUES (1,?,?,?,'open',NULL,NULL)", (archive, json.dumps(info), minimum))


def current(db):
    return db.execute("SELECT * FROM election WHERE id=1").fetchone()


def cast(raw):
    raw = raw.strip()
    if not 0 < len(raw) <= MAX_BALLOT:
        raise Refused("Invalid ballot size.")
    try:
        ballot = json.loads(raw)
        credential = ballot["credential"]
        if not isinstance(credential, str) or len(credential) > 256:
            raise ValueError()
    except (KeyError, TypeError, ValueError, UnicodeError, RecursionError):
        raise Refused("Expected a Belenios encrypted ballot.") from None
    with database() as db:
        row = current(db)
        if row["phase"] != "open":
            return "closed"
        with scratch(row["setup"]) as path:
            encrypted = path / "submission"
            encrypted.write_bytes(raw)
            tool(path, "election", "verify-ballot", "--ballot", str(encrypted))
        # Validate against immutable setup outside the write lock; recheck closure inside it.
        db.execute("BEGIN IMMEDIATE")
        if current(db)["phase"] != "open":
            return "closed"
        changed = db.execute("INSERT INTO ballots VALUES (?,?) ON CONFLICT(credential) DO NOTHING",
                             (credential, raw)).rowcount
        return "accepted" if changed else "already-counted"


def event(path, kind, data=b""):
    tool(path, "archive", "add-event", "--type", kind, data=data)


def trustee_share(setup, setup_hash, closed, closed_hash, trustee_id, secret, minimum, output):
    initial, sealed = setup.read_bytes(), closed.read_bytes()
    if fingerprint(initial) != setup_hash or fingerprint(sealed) != closed_hash:
        raise Refused("An independently agreed archive fingerprint differs.")
    inspect_setup(initial)
    with scratch(initial) as before, scratch(sealed) as after:
        tool(after, "election", "verify-diff", "--dir1", str(before), "--dir2", str(after))
        tool(after, "election", "verify")
        with tarfile.open(fileobj=io.BytesIO(sealed), mode="r:") as tar:
            events = [json.load(tar.extractfile(m)) for m in tar.getmembers() if m.name.endswith(".event.json")]
            ballot_events = events[1:-2]
            if ([e["type"] for e in events[-2:]] != ["EndBallots", "EncryptedTally"]
                    or any(e["type"] != "Ballot" for e in ballot_events)):
                raise Refused("Expected a single closed tally.")
            credentials = {json.load(tar.extractfile(e["payload"] + ".data.json"))["credential"] for e in ballot_events}
            if len(credentials) != len(ballot_events) or not 2 <= minimum <= len(credentials):
                raise Refused("Duplicate credential or insufficient participation.")
        data = tool(after, "election", "decrypt", "--trustee-id", str(trustee_id), "--privkey", str(secret.resolve()))
        with output.open("xb") as f:
            f.write(data)


def close_round():
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        row = current(db)
        if row["phase"] != "open":
            return row["phase"]
        if db.execute("SELECT count(*) FROM ballots").fetchone()[0] < row["minimum"]:
            db.execute("UPDATE election SET phase='suppressed'")
            return "suppressed"
        with scratch(row["setup"]) as path:
            for ballot, in db.execute("SELECT ciphertext FROM ballots ORDER BY credential"):
                event(path, "Ballot", ballot)
            event(path, "EndBallots")
            event(path, "EncryptedTally", tool(path, "election", "compute-encrypted-tally"))
            tool(path, "election", "verify")
            db.execute("UPDATE election SET phase='closed', archive=?", ((path / "round.bel").read_bytes(),))
        return "closed"


def release(shares):
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        row = current(db)
        if row["phase"] != "closed":
            raise Refused("Close an eligible round before publishing.")
        with scratch(row["archive"]) as path:
            for share in shares:
                event(path, "PartialDecryption", share.read_bytes().strip())
            result = tool(path, "election", "compute-result")
            event(path, "Result", result)
            tool(path, "election", "verify")
            totals = json.loads(result)["result"][0]
            db.execute("UPDATE election SET phase='published', archive=?, totals=?",
                       ((path / "round.bel").read_bytes(), json.dumps(totals)))


def application(env, start):
    headers = [("Cache-Control", "no-store"), ("X-Robots-Tag", "noindex, nofollow"), ("Referrer-Policy", "no-referrer"),
               ("X-Content-Type-Options", "nosniff"), ("Content-Security-Policy", "default-src 'none'; script-src 'self'; "
                "connect-src 'self'; style-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'")]
    def reply(status, body=b"", mime="text/plain; charset=utf-8"):
        start(status, [*headers, ("Content-Type", mime), ("Content-Length", str(len(body)))])
        return [body]

    origin = os.environ.get("ORTAKSES_BALLOT_ORIGIN", "http://localhost:8091")
    if env.get("HTTP_HOST") != urlsplit(origin).netloc:
        return reply("421 Misdirected Request")
    route, method = env["PATH_INFO"], env["REQUEST_METHOD"]
    try:
        if method == "GET":
            assets = {"/": ("booth.html", "text/html; charset=utf-8"), "/ballot.js": ("ballot.js", "text/javascript"),
                      "/ballot.css": ("ballot.css", "text/css")}
            if route in assets:
                name, mime = assets[route]
                return reply("200 OK", (HERE / name).read_bytes(), mime)
            if route in ("/api/round", "/round.bel"):
                with database() as db:
                    if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='election'").fetchone():
                        if route == "/api/round":
                            return reply("200 OK", b'{"phase":"setup"}', "application/json")
                        return reply("404 Not Found")
                    row = current(db)
                if route == "/round.bel":
                    return reply("200 OK", row["archive"] or row["setup"], "application/octet-stream")
                data = {**json.loads(row["info"]), "phase": row["phase"]}
                if row["phase"] == "published":
                    data["totals"] = json.loads(row["totals"])
                return reply("200 OK", json.dumps(data).encode(), "application/json")
        if method == "POST" and route == "/api/ballot":
            if env.get("HTTP_ORIGIN", origin) != origin:
                return reply("403 Forbidden")
            if env.get("CONTENT_TYPE", "").split(";")[0] != "application/json":
                return reply("415 Unsupported Media Type")
            length = int(env.get("CONTENT_LENGTH") or 0)
            if not 0 < length <= MAX_BALLOT:
                return reply("413 Content Too Large")
            outcome = cast(env["wsgi.input"].read(length))
            return reply("200 OK" if outcome == "accepted" else "409 Conflict", outcome.encode())
        return reply("404 Not Found")
    except (Refused, ValueError):
        return reply("400 Bad Request", b"invalid")
    except (sqlite3.Error, subprocess.TimeoutExpired):
        return reply("503 Service Unavailable", b"unavailable")


def cli():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="cmd", required=True)
    p = commands.add_parser("questions")
    p.add_argument("catalog", type=Path)
    p.add_argument("output", type=Path)
    p = commands.add_parser("member-key")
    p.add_argument("uuid")
    p.add_argument("private_output", type=Path)
    p = commands.add_parser("prepare")
    p.add_argument("uuid")
    p.add_argument("template", type=Path)
    p.add_argument("public_credentials", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("public_keys", type=Path, nargs="+")
    p = commands.add_parser("init")
    p.add_argument("setup", type=Path)
    p.add_argument("--minimum", type=int, required=True)
    p.add_argument("--host-held-demo-keys", action="store_true", help="Disclose that the host holds the fictional voter and trustee keys")
    p = commands.add_parser("encrypt")
    p.add_argument("setup", type=Path)
    p.add_argument("fingerprint")
    p.add_argument("credential", type=Path)
    p.add_argument("output", type=Path)
    commands.add_parser("close")
    p = commands.add_parser("trustee-share")
    p.add_argument("setup", type=Path)
    p.add_argument("setup_hash")
    p.add_argument("closed", type=Path)
    p.add_argument("closed_hash")
    p.add_argument("trustee_id", type=int)
    p.add_argument("secret", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--minimum", type=int, required=True)
    p = commands.add_parser("publish")
    p.add_argument("shares", type=Path, nargs="+")
    args = parser.parse_args()
    if args.cmd == "questions":
        export_questions(args.catalog, args.output)
    elif args.cmd == "member-key":
        print(member_key(args.uuid, args.private_output))
    elif args.cmd == "prepare":
        print(prepare(args.uuid, args.template, args.public_credentials, args.public_keys, args.output))
    elif args.cmd == "init":
        initialize(args.setup, args.minimum, host_held_demo_keys=args.host_held_demo_keys)
    elif args.cmd == "encrypt":
        encrypt(args.setup, args.fingerprint, args.credential, None, args.output)
    elif args.cmd == "close":
        print(close_round())
    elif args.cmd == "trustee-share":
        trustee_share(args.setup, args.setup_hash, args.closed, args.closed_hash, args.trustee_id,
                      args.secret, args.minimum, args.output)
    elif args.cmd == "publish":
        release(args.shares)


if __name__ == "__main__":
    os.umask(0o077)
    try:
        cli()
    except (OSError, ValueError, sqlite3.Error, subprocess.TimeoutExpired) as error:
        sys.exit(str(error))
