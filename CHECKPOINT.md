# Development checkpoint

## Round flow and rotation

`feature/round-flow-rotation` starts from `main` after PR #3. See [rules](docs/rules.md), [architecture](docs/architecture.md) and [import map](docs/map.md).

- Custom Pass & Play uses 4–13 names in list order. `game/local.js` keeps stable player records and excludes the current Game Master from the engine’s active seats. Only Results shows the whole scoreboard and the next Game Master. Rematches open a blank private handoff. Local sessions stay in memory and end on reload.
- Both modes require two or three complete clue passes, defaulting to two. Skips and timeouts resolve individual turns. The shared engine keeps the same roles, word, hint and order. Only Discussion can open voting. Older one-pass host sessions upgrade on restore.
- The online protocol, pending-action retries, departure handling and 1,040-entry word bank are unchanged.

## Verification

- All 35 Node tests passed. Coverage includes full rotations and wraparound at 4, 6 and 13 participants, up to five imposters, all score counters, private handoffs, early vote rejection, stale actions and an offline seat across both passes.
- A separate local smoke test passed 20 combinations of word source, clue format, turn order and pass count through tied votes and rematch.
- Simulated Chromium rooms of 3, 6 and 12 players passed two clue passes, discussion, voting, final guess, rematch, guest departure and host closure. All three tabs reloaded in the smallest room, including a host with legacy one-pass settings.
- Chromium at 375 and 768 pixels passed Random and offline Custom games. Checks included black handoffs, blank rematch fields, secret isolation, hidden votes, a returning Game Master and 3 or 12 active players.

## Remaining checks

This revision uses a simulated relay. A prior six-seat public relay lobby check covered readiness and departure only. Real-device backgrounding, Safari and Firefox remain unverified. The device owner must respect private handoffs. Graphify requires a connected repository. Run `npm run check` to regenerate the map and repeat the automated suite.
