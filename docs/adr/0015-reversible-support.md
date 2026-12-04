# ADR 0015 · Withdraw support on the one-click board

A participant can withdraw and reapply support with the original browser ticket for that proposal. Each encrypted message specifies the intended action and the revision the browser last confirmed. The database checks that revision, updates the support row and returns a receipt in one transaction. Retries that already match the current state are harmless. An older message cannot reverse a newer decision. Previously recorded support starts at revision one. Older clients can still submit an initial support.

Withdrawal deletes the active support row. After the first withdrawal, the one-click database retains the latest revision against a SHA-256 digest of the proposal ID and random ticket. It stores no event list or timestamps. A party holding the ticket and proposal ID can match that digest. The origin can observe all changes when counting and public totals can reveal small differences. Clearing the browser ticket loses the ability to withdraw that support.

An eleventh support promotes a candidate under the same SQLite lock. Later withdrawals change its displayed count and keep the proposal on the agenda. The Demo tab simulates the same actions locally. This decision applies only to the one-click trial and demo.

The current promotion threshold is ten supports. [Threshold change](0016-ten-supports.md)
