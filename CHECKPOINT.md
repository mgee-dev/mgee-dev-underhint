# Development checkpoint

## Dynamic clue rounds

`feature/dynamic-clue-rounds` follows PR #6. See [rules](docs/rules.md), [architecture](docs/architecture.md) and the [dependency map](docs/map.md).

- Both modes require two complete clue passes. The online host or shared Pass & Play screen can then request another pass or start voting. Timed discussions still open voting on expiry.
- Each extra pass starts a new stage with fresh deadlines. Earlier clues, roles, word, hint, chat, active seats and Game Master remain unchanged. Scoring and Game Master rotation wait until the game ends.
- There is no configured pass count. The engine reserves space for a full pass before accepting one. A full board remains visible and voting still works. See the architecture notes for byte budgets.
- Recovery discards the obsolete pass setting. An old one-pass discussion resumes at pass two. Existing clue turns, votes and results continue. Online codes remain 12 characters with 16-character legacy support. Pass & Play stays offline after loading and in memory only.

## Verification

- `npm run check` passed with simulated 3-, 6- and 12-player rooms, legacy recovery and Random and Custom play at phone and tablet widths.
- All 39 Node tests passed, including early votes, duplicate and conflicting commands, deadlines, simultaneous privacy, legacy recovery, full boards, rotation, scores and rematches.
- The three-player Chromium game completed four passes with all clients reloading during pass three. Guest screens lacked host controls.
- Separate four-pass Chromium checks passed with six simultaneous online seats and three active offline Custom players. The latter checked board history, private handoffs and Game Master rotation at rematch.

## Remaining checks

The browser suite uses a simulated relay. Public relay behavior, physical device backgrounding, Safari and Firefox remain unverified for this revision. Run `npm run check` to regenerate the dependency map and repeat the suite.
