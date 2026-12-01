"""Offline integration test with real Belenios ballots and isolated synthetic roles."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
import io
import json
import os
import unittest

import round as r
from example import create_example


def http(path, body=None):
    env = {"PATH_INFO": path, "REQUEST_METHOD": "POST" if body is not None else "GET",
           "HTTP_HOST": "localhost:8091", "CONTENT_TYPE": "application/json",
           "CONTENT_LENGTH": str(len(body or b"")), "wsgi.input": io.BytesIO(body or b"")}
    response = []
    data = b"".join(r.application(env, lambda status, headers: response.append(status)))
    return response[0], data


class SecretRound(unittest.TestCase):
    def setUp(self):
        scratch = TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.path = Path(scratch.name)
        self.host = self.path / "collector"
        self.host.mkdir()
        os.environ["ORTAKSES_ROUND_DIR"] = str(self.host)
        demo = self.path / "demo"
        create_example(demo)
        self.setup = demo / "setup.bel"
        self.hash = (demo / "fingerprint.txt").read_text().strip()
        self.private = [demo / f"member-{i}.key" for i in range(1, 4)]
        self.trustees = [demo / f"trustee-{i}" / "secret.key" for i in range(1, 3)]
        self.uuid = r.event_data(self.setup.read_bytes(), "Setup")[0]["uuid"]
        r.initialize(self.setup, 3)

    def ballot(self, filename, choices, who):
        file = self.path / filename
        r.encrypt(self.setup, self.hash, who, choices, file)
        return file.read_bytes()

    def test_cast_close_release(self):
        self.assertEqual(http("/api/round")[0], "200 OK")
        self.assertNotIn("totals", json.loads(http("/api/round")[1]))
        self.assertEqual(http("/round.bel")[1], self.setup.read_bytes())
        self.assertEqual(http("/api/support", b'{"proposal":"remote"}')[0], "404 Not Found")
        self.assertEqual(http("/api/ballot", b"[[1,0,0]]")[0], "400 Bad Request")
        outsider = self.path / "outsider"
        r.member_key(self.uuid, outsider)
        self.assertEqual(http("/api/ballot", self.ballot("outside", "1", outsider))[0], "400 Bad Request")
        with self.assertRaises(r.Refused):
            r.encrypt(self.setup, "wrong-setup", self.private[0], "1", self.path / "wrong")
        a = self.ballot("a", "1 3", self.private[0])
        b = self.ballot("b", "1 3", self.private[0])
        self.assertNotEqual(a, b)
        with ThreadPoolExecutor(max_workers=2) as pool:
            outcomes = list(pool.map(lambda vote: http("/api/ballot", vote)[1], [a, b]))
        self.assertCountEqual(outcomes, [b"accepted", b"already-counted"])
        self.assertEqual(http("/api/ballot", self.ballot("c", "2", self.private[1]))[1], b"accepted")
        self.assertEqual(http("/api/ballot", self.ballot("d", "1", self.private[2]))[1], b"accepted")
        tampered = json.loads(a)
        tampered["answers"] = []
        self.assertEqual(http("/api/ballot", json.dumps(tampered).encode())[0], "400 Bad Request")
        with self.assertRaises(r.Refused):
            r.release([])
        self.assertEqual(http("/round.bel")[1], self.setup.read_bytes())
        self.assertEqual(r.close_round(), "closed")
        self.assertEqual(r.close_round(), "closed")
        self.assertEqual(http("/api/ballot", a)[1], b"closed")
        self.assertNotIn("totals", json.loads(http("/api/round")[1]))
        closed = http("/round.bel")[1]
        archive = self.path / "closed.bel"
        archive.write_bytes(closed)
        with self.assertRaises(r.Refused):
            r.trustee_share(self.setup, self.hash, archive, r.fingerprint(closed), 1,
                            self.trustees[0], 4, self.path / "forbidden")
        shares = []
        for i, key in enumerate(self.trustees, 1):
            f = self.path / ("share-" + str(i))
            r.trustee_share(self.setup, self.hash, archive, r.fingerprint(closed), i, key, 3, f)
            shares.append(f)
        with self.assertRaises(r.Refused):
            r.release(shares[:1])
        self.assertEqual(http("/round.bel")[1], closed)
        r.release(shares)
        published = json.loads(http("/api/round")[1])
        self.assertEqual(published["phase"], "published")
        self.assertEqual(list(map(int, published["totals"])), [2, 1, 1])
        with r.scratch(http("/round.bel")[1]) as directory:
            r.tool(directory, "election", "verify")
        with r.database() as db:
            self.assertEqual([row[1] for row in db.execute("PRAGMA table_info(ballots)")], ["credential", "ciphertext"])
        stored = (self.host / "round.sqlite").read_bytes()
        for key in self.private + self.trustees:
            self.assertNotIn(key.read_bytes().strip(), stored)

    def test_waiting_for_external_setup(self):
        empty = self.path / "uninitialized"
        empty.mkdir()
        os.environ["ORTAKSES_ROUND_DIR"] = str(empty)
        self.assertEqual(http("/api/round"), ("200 OK", b'{"phase":"setup"}'))
        self.assertEqual(http("/round.bel")[0], "404 Not Found")
        self.assertNotEqual(http("/api/ballot", b'{}')[0], "200 OK")

    def test_host_held_demo_keys_disclosed_on_round(self):
        self.assertNotIn("hostHeldDemoKeys", json.loads(http("/api/round")[1]))
        single_host = self.path / "single-host"
        single_host.mkdir()
        os.environ["ORTAKSES_ROUND_DIR"] = str(single_host)
        r.initialize(self.setup, 3, host_held_demo_keys=True)
        self.assertIs(json.loads(http("/api/round")[1])["hostHeldDemoKeys"], True)
        self.assertIn(b"administrator can read individual ballots", http("/")[1])
        self.assertEqual(http("/round.bel")[1], self.setup.read_bytes())

    def test_small_round_stays_closed(self):
        raw = self.ballot("single", "2", self.private[0])
        self.assertEqual(r.cast(raw), "accepted")
        self.assertEqual(r.close_round(), "suppressed")
        self.assertEqual(r.cast(raw), "closed")
        self.assertNotIn("totals", json.loads(http("/api/round")[1]))
        self.assertEqual(http("/round.bel")[1], self.setup.read_bytes())
        with self.assertRaises(r.Refused):
            r.release([])
        with self.assertRaises(r.Refused):
            r.initialize(self.setup, 3)

    def test_board_export_freezes_only_published_titles(self):
        catalog, template = self.path / "catalog.json", self.path / "questions.json"
        catalog.write_text(json.dumps({"catalog": [
            {"stage": "proposal", "title": "Room", "titleTr": "Oda", "count": 11},
            {"stage": "candidate", "title": "Draft", "count": 9}]}))
        r.export_questions(catalog, template)
        question = json.loads(template.read_bytes())["questions"][0]
        self.assertEqual(question["answers"], ["Oda"])
        self.assertEqual(question["max"], 1)
        self.assertNotIn("count", template.read_text())


if __name__ == "__main__":
    unittest.main()
