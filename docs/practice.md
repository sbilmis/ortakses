# Test the shared trial

The shared board opens in Turkish regardless of browser language. Select **English** to switch languages. The address ends in `#en` and retains English after a reload. A link without the fragment opens in Turkish. No cookie or language preference record is needed.

1. Open the main board from two separate browser profiles. Record the remote work total in both.
2. Support remote work from the first profile and reload the second. Both show one additional support. A second attempt from the first profile leaves the total unchanged, even after reloading.
3. Support from the second profile. Reopen the board and confirm the total rose by two from the original baseline. Submit a fictional candidate and check that it also appears on the other device.
4. For a local operator test, recreate the container with the same named volume. The catalog, counts and duplicate protection persist.

## Try the isolated practice round at `/practice.html`

Open the private HTTPS address supplied by the operator from a Tailscale-connected device. A current desktop browser with WebAssembly and JavaScript enabled is sufficient. The first list shows the maintenance calendar, quiet workspace and remote work option under **Proposals**. **Candidates** follows it with a vehicle entry sticker fee request and a New Year gift request. In Turkish this section is called **Aday talepler**. You can switch between English and Turkish at the top of the page.

| Action | What to look for | Calendar / workspace |
| --- | --- | --- |
| Choose **Start practice** | Twelve synthetic members enroll. Your tab uses one of them for the following attempts. | 0 / 0 |
| Choose **Support** beside the maintenance calendar | The verifier accepts the proof. | 1 / 0 |
| Choose **Support** on the calendar again | A fresh proof produces the same scoped identifier. SQLite rejects the duplicate. | 1 / 0 |
| Support the quiet workspace | The same member can support another proposal. Expand **Compare proposal-specific vote identifiers** to see both values. | 1 / 1 |
| Choose **Test a non-member vote** | A fictional voter from another group tries to support the calendar. The verifier rejects the vote. You can still use your own support. | 1 / 1 |
| Reload the tab | The disposable round disappears. Start again to generate new secrets. | 0 / 0 |

The non-member button belongs to the practice board. On a shared deployment a member would first enroll with the eligibility service. Each ordinary support request would carry an anonymous proof tied to the authorized group and proposal. A forwarded board link alone gives the recipient no credential. The participation service rejects a missing proof or one for another group before recording support. An operator can exercise the same rejection check on an isolated test board with synthetic credentials.

After the first accepted support, **Support by proposal** plots the counts from this tab on a common scale from zero to the size of the enrolled cohort. Support the workspace first to see it lead. Support the calendar next to see a tie. Duplicate attempts leave both bars unchanged. Each member can support both proposals, so equally high counts leave the question of which one to negotiate first open.

## Test a candidate

1. Choose **Start practice**, then **Add a candidate**. Enter “Shared desk lamps”, select **Infrastructure and resources**, and choose **Add anonymously**. The card shows zero of eleven supporters in **Candidates**. Each member has one submission slot per round.
2. Expand **Practice controls** on the card. Choose **Simulate 10 other supporters**. Ten other enrolled synthetic identities each generate a proof. The card stays in Candidates at ten. Repeating the simulation adds zero.
3. Choose **Support**. Your own endorsement is the eleventh. Find the card under **Proposals** and in the chart at eleven. Choose **Support** again and the count stays at eleven.
4. Reload, start a fresh round, and add a fictional candidate. You can again simulate ten supporters. Choose **Jump past the deadline** under its practice controls. The candidate and its supports disappear. Automatic expiry requires no moderator.

The last eligible date is shown in UTC, one calendar month after submission. The candidate remains eligible throughout that day. Two other synthetic members submit the starter candidates using regular publication proofs. Each starts with zero support and the tester retains a submission slot. Each browser tab has its own twelve synthetic identities. These practice controls operate entirely on this disposable board.

## Who can remove a candidate?

Only the designated local moderator operator has an early-removal command. It accepts the policy reasons `spam`, `unintelligible`, and `identifying-information`. Low support expires on schedule. Criticism is legitimate content. The decision record contains the candidate ID, reason code and UTC day. Readers can inspect decisions without an author lookup.

For a local fixture database, use the following command shapes. Substitute the existing participation database path and a candidate ID returned by `list`. The operator needs OS-level write access. Use the sweep at UTC midnight for scheduled cleanup of a persistent file. The in-tab rehearsal needs no scheduled host job.

```sh
printf '%s' '{}' | node bin/participation.mjs list /path/to/participation.sqlite
printf '%s' '{"proposal":"<candidate-id>","reason":"unintelligible"}' | node bin/moderation.mjs remove /path/to/participation.sqlite
printf '%s' '{}' | node bin/participation.mjs decisions /path/to/participation.sqlite
printf '%s' '{}' | node bin/moderation.mjs sweep /path/to/participation.sqlite
```

The browser generates the identities and proofs, executes the same eligibility and verification handlers as the CLI, and runs SQLite in memory using sql.js. The two logical databases and client share one browser worker. The page displays counts from its own local test database. Participants on different devices each have their own round. This exercise cannot evaluate multi-user hosting, independent operators, network anonymity or real-world disclosure policy. The CLI suite additionally races separate verifier processes against a shared SQLite file.

## Run the preview on another development host

Use the standard locked installation, then run these commands in order.

```sh
npm run artifacts
npm run practice:build
npm run practice:serve
```

The native server selects an unused IPv4 loopback port and prints the URL. It serves an allowlist of assets and the shared trial API. It has no per-request log. For private remote access, inspect existing Tailscale Serve mappings, choose an unused HTTPS port and set PRACTICE_PUBLIC_HOST to the exact tailnet hostname and external port before starting the server. Point only that Serve mapping at the printed loopback address. Stop the mapping and server when testing is finished. The application does not configure Tailscale itself.

A private operator may link `.practice-site/private-candidates.json` to a local fixture file outside the checkout. The private server reads it once at startup in place of the generic `candidates.json`. The fixture generator in `practice/starter-candidates.mjs` accepts an optional display name for the staff group and derives the candidate ID from the resulting canonical draft. Keep private names and correspondence outside source control. Every device that can load the private board can read its candidate text.

## Trying the simpler chat version

For an informal comparison, have the organizer post “Should we publish a shared maintenance calendar?” with **Support** and **Do not support** as the two options in a private test group. Use test accounts and harmless questions. Check with a second account what a group member and the organizer can see. Then post the quiet-workspace question as a **separate poll** to allow independent support.

- **WhatsApp** offers **Hide voter names** and **Allow multiple answers**. Enable the former and disable the latter before sending the poll. Members see counts. WhatsApp describes hiding as a setting for the poll results screen. [WhatsApp Help Center](https://faq.whatsapp.com/796470361614974/)
- **Telegram** offers anonymous polls, single selections, a revoting control and the option to hide results until the time limit. For this exercise use anonymous voting, one selection, disabled revoting and results at close. [Anonymous polls](https://telegram.org/blog/polls-2-0-vmq) · [Current poll controls](https://telegram.org/blog/ai-editor-mighty-polls-and-more)
- **LimeSurvey** offers a self-hostable alternative for a one-off consultation. Turn on anonymized responses, issue one single-use participant token per eligible person and disable multiple responses with one code. Answers to two questions on one survey response can be associated with each other. Use separate surveys and separate tokens if that association matters, and review infrastructure logs. [Participant settings](https://www.limesurvey.org/manual/Participant_settings)

An ordinary chat poll is posted by an identifiable account. Group membership, account ownership and visible results have different implications from an independently audited institutional register and proposal-scoped anonymous proofs. For a sensitive employee request, decide who must be unable to identify the author or voters before choosing the tool.
