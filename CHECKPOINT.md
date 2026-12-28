# Development checkpoint

## Game Mode Engine 2.0

Branch `feature/game-mode-engine-2` starts from main after PR #7. See [rules](docs/rules.md), [architecture](docs/architecture.md), [security](docs/security.md) and [dependency map](docs/map.md).

- `game/modes.js` defines Classic, Undercover, Odd Question, Double Deception, Last Standing and The Insider. Online and Pass & Play share one state machine, mode selector, card and result components. Standings are separate by mode.
- The existing 1,040 words remain intact. `game/content.js` adds 40 reversible word pairs with common hints and 30 question pairs. The Game Master can supply custom prompts offline. Wording and answer compatibility still require human judgement.
- Elimination keeps the original deal and active subset separate. One runoff precedes a random draw on repeated ties. An eliminated online host spectates and timed transitions continue. Unlimited discussion becomes 60 seconds in that case. Each match scores once and only a completed match advances the Game Master.
- Wire and checkpoints use version 2. Incompatible sessions are rejected with a message. Finish older rooms before updating, refresh every client and create a fresh room. Full 16-character invitations remain valid between compatible builds. No deployment or new dependencies.

## Verification

- `npm run check` passed. The full Chromium suite covers Classic 3-, 6- and 12-seat simulations, legacy code handling, mobile/tablet handoffs and all new modes online and offline through results and rematch. Double Deception reloads all seats after an elimination.
- Final Node run passed 62 tests. Coverage includes hidden data, simultaneous reveal, eligibility, wins and losses, runoffs, scoring, recovery, incompatible peers and resource bounds. A 12-player Last Standing stress case completed ten eliminations with long clues and full chat below 60 KiB per view.
- Extra checks passed 48 offline Random matches at minimum and maximum sizes. Repeated mode tests identified an overlapping word pair. Replacing Pen with Marker and adding a containment check passed 30 consecutive runs.

## Remaining checks

Online browser tests use a simulated relay. Live relay, physical devices, Safari and Firefox remain unverified for this revision. Test latency and game balance with real groups before broad release. Run `npm run check` to regenerate the map and repeat automated checks.
