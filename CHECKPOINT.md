# Development checkpoint

[PR #1](https://github.com/mgee-dev/mgee-dev-underhint/pull/1) tracks `feature/initial-game` into `main`. No merge or deployment. See [architecture](docs/architecture.md) and [module map](docs/map.md). The gameplay engine, 1,040 words, settings and styles are unchanged by the reliability correction.

- The encrypted per-seat transport retains active frames, combines sync tags with queued guest actions and replays unresolved actions by original UUID. The host repeats the last private decision. Failed recovery warns on an unconfirmed action.
- Leave clears tab recovery immediately, then allows up to 2.5 seconds total for ordered delivery. Unpaired seats expire after 90 seconds. Departed and expired seats remain offline through scoring and are removed on return to the lobby.
- `npm run check` passed all 25 Node tests and isolated Chromium games with an in-memory relay. Fault cases include interrupted clue, vote and final guess, lost receipts, simultaneous refresh, stale deadlines, one-way loss, incomplete joins, departure during play and a disconnected seat during unlimited clues.
- Simulated 3, 6 and 12-seat games passed typed clues, discussion, voting, final guess, rematch, explicit guest exit, host closure and tab cleanup. The three-seat run also checked expired pending-action recovery and reloaded all tabs during play.
- One six-seat public relay check passed lobby readiness, guest departure, host closure and local cleanup using `PUBLIC_RELAY=1 PUBLIC_SIZE=6 npm run browser`. Chromium used an isolated profile trusting the environment proxy roots and recorded 13 aborted requests across the run, including teardown. Earlier build evidence included two three-seat public rounds. No public 6/12-seat full rounds or 12-seat public lobby test. Keep public traffic limited.
- Delivery during a partition or abrupt tab shutdown is best effort. Physical mobile backgrounding and Safari/Firefox remain unverified. Graphify still requires a connected GitHub installation. Context Mode was unavailable. The import map refreshes locally with the checks.

## Pass & Play branch

Added a separate one-device mode for 3–12 players using the existing game engine and word bank. Local handoffs, private roles and votes, typed or spoken clues, simultaneous submissions, discussion, optional final guesses, scores and rematches require no relay. Local state is memory-only and rounds are untimed. Added local engine tests; execute npm test and browser verification before release. Online transport is unchanged.
