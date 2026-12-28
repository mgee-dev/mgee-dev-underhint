# Development checkpoint

[PR #1](https://github.com/mgee-dev/mgee-dev-underhint/pull/1) tracks `feature/initial-game` into `main`. No merge or deployment. See [architecture](docs/architecture.md) and [module map](docs/map.md). The gameplay engine, 1,040 words, settings and styles are unchanged by the reliability correction.

- The encrypted per-seat transport retains active frames, combines sync tags with queued guest actions and replays unresolved actions by original UUID. The host repeats the last private decision. Failed recovery warns on an unconfirmed action.
- Leave clears tab recovery immediately, then allows up to 2.5 seconds total for ordered delivery. Unpaired seats expire after 90 seconds. Departed and expired seats remain offline through scoring and are removed on return to the lobby.
- `npm run check` passed all 25 Node tests and isolated Chromium games with an in-memory relay. Fault cases include interrupted clue, vote and final guess, lost receipts, simultaneous refresh, stale deadlines, one-way loss, incomplete joins, departure during play and a disconnected seat during unlimited clues.
- Simulated 3, 6 and 12-seat games passed typed clues, discussion, voting, final guess, rematch, explicit guest exit, host closure and tab cleanup. The three-seat run also checked expired pending-action recovery and reloaded all tabs during play.
- One six-seat public relay check passed lobby readiness, guest departure, host closure and local cleanup using `PUBLIC_RELAY=1 PUBLIC_SIZE=6 npm run browser`. Chromium used an isolated profile trusting the environment proxy roots and recorded 13 aborted requests across the run, including teardown. Earlier build evidence included two three-seat public rounds. No public 6/12-seat full rounds or 12-seat public lobby test. Keep public traffic limited.
- Delivery during a partition or abrupt tab shutdown is best effort. Physical mobile backgrounding and Safari/Firefox remain unverified. Graphify still requires a connected GitHub installation. Context Mode was unavailable. The import map refreshes locally with the checks.

## Pass & Play branch

[PR #2](https://github.com/mgee-dev/mgee-dev-underhint/pull/2) adds a local, untimed mode for 3–12 players. Each private turn replaces the previous content with a black screen and one button showing the next name. Tapping the name reveals the turn. Hide, visibility loss and page freeze restore the cover. Shared discussion and results remain public. No local round is saved or relayed.

Chromium tests at 375 and 768 pixels passed name-only handoffs, outside taps, hiding, simulated visibility and freeze events, voting, results, rematch and reload. The tablet case includes a successful final guess. Role assertions use DOM text to ignore uppercase heading styles. Physical app switching and OS previews remain unverified. Handoffs rely on players respecting the displayed name.

Full `npm run check` passed all 27 Node tests, 3/6/12-seat simulated online rounds and both local Chromium scenarios.

## Custom word setter

Added an optional custom word source for Pass & Play. A separate, non-playing setter receives the same private handoff before each round and supplies a word and related hint. Their name cannot duplicate a player's; they are excluded from the game roster and scoring. The default random-word mode and online action payloads are unchanged. Added regression coverage; tests still need execution on this branch.
