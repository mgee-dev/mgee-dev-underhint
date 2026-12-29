# Development checkpoint

## Party Engine 3.0

Branch `feature/party-engine-3` starts at `d486aa8` after PR #9. See [architecture](docs/architecture.md), [rules](docs/rules.md), [security](docs/security.md) and [module map](docs/map.md).

- `game/party.js` handles eligible modes, stored settings, readiness, private ballots and cleanup. `game/standings.js` maintains the party ledger. `ui/party.js` serves both controllers. Local roster edits and master rotation use stable IDs. No new services, audio or dependencies.
- Casual has no match target. Tournaments run 1–999 matches. Rank by wins alone with joint champions. Party history keeps the newest 10 records within 22 KiB. There is room for 48 current and former scored identities. No prompts or mode ballot choices enter history.
- Wire and recovery version 3 require a new room after upgrading. Compatible clients still accept 12- and 16-character invitations. Online ballots close after 45 seconds. Local ballots have no timer. Existing encryption, tab recovery, 64 KiB transport limit and four-hour online room lifetime remain in place.

## Verification

- `npm run check` passed, including the generated map, all six modes online and offline, legacy invitations and responsive presentation checks. Node passed 72 tests including all ordered mode switches, joint winners, a lost mode-vote receipt across dual reload, departure during voting, replacement seats and bounded history through extended roster churn.
- Chromium simulated 3- and 12-seat tournaments in a single room each with a private mode ballot, manual selection and final standings. The 3-seat run also reloaded all tabs between games and during voting. Local tournaments passed at 375, 768 and 1280 px with 3, 6 and 12 active players.
- Extra checks passed a 13-person Custom tournament spanning all six modes and 144 mode ballots. Everyone played 12 matches and served once. A 320 px browser check passed duplicate-name rejection, roster changes, minimum player locks, manual switching and a private first-master handover.

## Remaining checks

Browser multiplayer uses an in-memory relay. Live relay performance, physical devices, Safari and Firefox remain unverified for this change. Finish existing rooms before updating. No deployment or merge.
