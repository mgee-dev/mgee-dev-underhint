# Development checkpoint

## Online room codes

`feature/short-room-codes` follows PR #5. New rooms use 12 Web Crypto symbols from the original 32-character alphabet (60 random bits). The lobby and clipboard show three groups of four. `joinRoom` normalizes case, spaces and hyphens and accepts complete 12- or 16-character codes. Existing rooms retain their original codes and saved sessions. Encryption, wire version, gameplay and Pass & Play are unchanged.

- `npm run check` passed all 37 Node tests, 3-, 6- and 12-player simulated games and Random and offline Custom Pass & Play at phone and tablet widths. Three-seat Chromium games with both invitation lengths passed copy, invalid input, join, refresh, rematch, departure and closure using the simulated relay.
- A separate mixed-version check used the previous release (`71ef8f2`). A new guest joined an older host and both recovered after the host updated. An older guest rejected a new 12-character code and joined after refreshing to the new version.
- No deployment or public relay test in this revision. During rollout, advise guests still seeing the old 16-character prompt to refresh.

## Previous work · Round flow and rotation

`feature/round-flow-rotation` starts from `main` after PR #3. See [rules](docs/rules.md), [architecture](docs/architecture.md) and [import map](docs/map.md).

- Custom Pass & Play draws the first Game Master at random from 4–13 participants or accepts a name from the roster. Both paths rotate in list order. `game/local.js` keeps stable player records and excludes the current Game Master from the engine’s active seats. Only Results shows the whole scoreboard and the next Game Master. Rematches open a blank private handoff. Local sessions stay in memory and end on reload.
- Both modes require two or three complete clue passes, defaulting to two. Skips and timeouts resolve individual turns. The shared engine keeps the same roles, word, hint and order. Only Discussion can open voting. Older one-pass host sessions upgrade on restore.
- The online protocol, pending-action retries, departure handling and 1,040-entry word bank are unchanged.

### Verification

- All 36 Node tests passed. Coverage includes random and manual starts at every seat, full rotations and wraparound at 4, 6 and 13 participants, up to five imposters, all score counters, private handoffs, early vote rejection, stale actions and an offline seat across both passes.
- In 12 fresh four-person Chromium sessions, each participant was drawn first at least twice. Selecting a name also worked after renaming the seat. Removing the selected seat reset the choice to Random.
- Simulated Chromium rooms of 3, 6 and 12 players passed two clue passes, discussion, voting, final guess, rematch, guest departure and host closure. All three tabs reloaded in the smallest room, including a host with legacy one-pass settings.
- Chromium at 375 and 768 pixels passed Random and offline Custom games. Checks included the first Game Master selector, black handoffs, blank rematch fields, secret isolation, hidden votes, a returning Game Master and 3 or 12 active players.

### Remaining checks

This revision uses a simulated relay. A prior six-seat public relay lobby check covered readiness and departure only. Real-device backgrounding, Safari and Firefox remain unverified. The device owner must respect private handoffs. Graphify requires a connected repository. Run `npm run check` to regenerate the map and repeat the automated suite.
