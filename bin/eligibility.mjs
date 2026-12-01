import { createHash, randomBytes, timingSafeEqual } from "node:crypto"
import { eligibility } from "../src/eligibility.mjs"
import { runLocalCommand } from "../src/local-command.mjs"

const tickets = {
    create: () => randomBytes(32).toString("hex"),
    digest: ticket => createHash("sha256").update(ticket, "ascii").digest(),
    equal: timingSafeEqual
}

await runLocalCommand((db, command, request) => eligibility(db, command, request, tickets))
