# Underhint

A private-room social deduction game for 3–12 players. Give clues, compare notes and find the imposter. Play entirely in text or talk outside the game. No microphone, accounts, API keys, build server or paid services.

## Choose a game

Select a mode on the homepage to see its player count, difficulty and win condition. From there you can create an online room or start Pass & Play with that mode selected. **Create room**, **Join room** and **Pass & Play** also work directly from the homepage. In setup, choose a mode with a tap or use the arrow keys. **Advanced settings** shows the options that apply to your game.

| Mode | Active players | What makes it different |
|---|---|---|
| Classic | 3–12 | Find the imposters. A caught imposter can steal the win with a final guess if enabled. |
| Undercover | 3–12 | Two related words, identical cards. Find someone with the minority word. |
| Odd Question | 3–12 | Answer a private question, then spot who answered a different one. |
| Double Deception | 6–12 | Eliminate both the undercover players and the hint-only imposters before they reach parity. |
| Last Standing | 3–12 | Eliminate every imposter before they reach parity. Each elimination reveals a role. |
| The Insider | 3–12 | Only the Insider knows the word. Everyone else shares a hint and tries to catch them. |

## Gameplay Engine 4.0

Open **Advanced settings** in setup or the lobby. Presets change the visible controls. Edit any setting to make a Custom setup. The chosen game, roster, prompt source and party length stay in place.

| Preset | What changes |
|---|---|
| Classic Party | Familiar pacing, Balanced roles, fixed order after the initial shuffle and each mode’s usual ties |
| Quick Play | Vote directly after two passes, shorter online timers and shared spoken turns on one device |
| Strategic | Private majority decisions, randomised order and one runoff |
| Competitive | Simultaneous typed clues, Adaptive roles, one runoff and 60 seconds for online discussion |
| Custom | Keep the current settings and adjust them individually |

Defaults keep host or shared discussion control, Standard hints, named clues and private local turns. Randomised order is recommended for a different shuffle every pass. Odd Question always has one typed answer and a discussion. Other word games require at least two passes. For anonymous clues choose **Typed** and **Simultaneous**. The whole pass appears together in shuffled order. Play with a trusted host who can inspect incoming messages.

## Word Engine 2.0

Choose a **Content pack**, keep **Mixed categories** or select a single category. Under Mixed, expand **Exclude categories** to skip topics. The setup count shows how many prompts fit. Changing pack starts with all its categories and levels. Filters apply to built-in games and can be changed between matches.

| Library | Distinct entries |
|---|---:|
| Classic, Last Standing and The Insider | 3,336 words in 30 categories |
| Undercover | 700 related pairs |
| Double Deception | 665 of those pairs with two approved shared hints each |
| Odd Question | 494 question pairs |

**Prompt difficulty** changes which words, pairs or questions appear. **Hint difficulty** changes how much help the opposing side gets. Both default to familiar play with Mixed prompts and Standard related hints. Easy, Standard and Hard hints cover all words. Blind is available in Classic and Last Standing. The Insider needs a meaningful group hint.

The host draws prompts locally. No external service supplies content. A bounded history reduces repetition across modes. Custom entries stay under Game Master control. See the [content guide and simulation](docs/content.md), [counts by category and difficulty](docs/content-counts.md) and [rules](docs/rules.md).

## Play a party

Set **Party format** at creation. Casual has no match limit. Tournaments finish after 3, 5, 10 or a custom 1–999 matches. Every player on the winning side earns one win. The highest total wins the tournament, with joint champions for equal totals.

Select **Party lobby** after results. The host or group can keep the current mode or open **Choose mode**.

- **Manual** selects an available game. Double Deception requires six active players.
- **Random** draws uniformly from eligible games. You can exclude the last game.
- **Democratic** opens one private ballot per active player. Online voting lasts up to 45 seconds. Pass & Play uses the black handover. The next Game Master sits out. Ties are drawn uniformly.

Expand a name under **Party standings** for totals and mode statistics. **Match history** keeps recent winners, roles, final votes and changes to scores. The history window holds up to 10 completed matches and 22 KiB. Standings outlive that window. A party supports up to 48 current and former scored identities, including Game Masters. A new seat starts fresh even when it reuses a departed player's name.

## Play online

1. Select **Create room**, enter your nickname, choose a mode and review its settings. Share the 12-character room code privately using **Copy code**. Keep the host tab active.
2. Friends select **Join room**, enter the code and ready up. Lowercase letters, spaces and hyphens are accepted. The host starts when everyone is ready. Changing settings resets guest readiness.
3. Read your private card. In word games, give two rounds of subtle clues. With Host control the host can choose **Another clue round** or **Start voting**. In Odd Question, type one answer. The majority question appears with all answers when submissions close.
4. Select another player and choose **Lock vote** to confirm. You can change your selection until you lock it. In elimination games, surviving players give another round of clues after each elimination until one team wins. The host selects **Party lobby** to return to the same room. Guests can join between matches and the host can remove inactive players. The room code stays the same. At the end of a tournament select **Final standings**.

The newest clues appear first. A check marks a completed clue and a lock means a simultaneous submission is still private. The eye button reopens your card while you’re active. Results show who voted for whom on the final ballot and how many votes each player received. **Skip reveal** finishes the animation immediately. **Settings** offers larger text and reduced motion for both play styles. The game also respects the device’s reduced motion preference.

**Compatibility** — Word Engine keeps protocol and tab checkpoint version 4. Existing v4 parties can continue. Older v4 clients can play but may show only basic category or difficulty labels. Refresh all tabs for the complete controls. Both 12-character and legacy 16-character invitations work. Protocol versions before v4 still require a new room.

Online rooms retain the four-hour lifetime and ten-minute disconnected-seat recovery window. Keep the host tab open. Returning to the same tab recovers the lobby or an in-progress vote or discussion decision while the checkpoint is valid.

See [rules and scoring](docs/rules.md), [architecture and protocol](docs/architecture.md), [security limits](docs/security.md) and the [module map](docs/map.md).

## Pass & Play (one device)

Choose **Pass & Play** and select any mode. Enter names and pass the phone or tablet to the person named on the black screen. Only that person should tap their name. **Hide my screen** or switching away covers the turn again. Discuss and choose the next step together. Vote privately.

**Random** draws from the selected built-in content. After the local page has loaded, all packs, clues and rematches work offline.

**Custom** adds one Game Master to the active player count (7–13 total in Double Deception, 4–13 otherwise). Choose a starting name or keep **Random**. The Game Master privately supplies the prompts, sits out the entire match and earns no points. Hiding the form clears its contents. After each completed Custom match, the next eligible person receives a blank form. Random matches pause that rotation. Use **Same mode** for an immediate rematch or **Party lobby** to edit names, add or remove participants, change word source or select another mode. A rename preserves the seat and its scores.

Ordered rotation follows the roster. Shuffled gives everyone a turn in a random cycle. Independent random draws afresh and can repeat. For shared turns, select Spoken, Sequential and **Quick spoken turns**. After the private reveals, tap **Clue given** to move on. Use **Pass privately** for reminders. Return to the shared screen before handing back the device.

Local rounds are untimed. The local page makes no relay requests and keeps game state only in memory; reloading or leaving the page ends the session. Once loaded, it can continue without a network connection. A fresh offline page load is not guaranteed. The mode assumes players honour the handoff screen; it cannot prevent someone with access to the device or developer tools from inspecting state.

## Run locally

Use Node 22+ and Python 3. Run `npm start` in this directory, then open <http://localhost:3000/>. Use separate tabs for each seat. The game requires Web Crypto on HTTPS or localhost. HTTP on a LAN address will not work for play. Always use a static server. No npm install is required for the game or unit tests.

The development server binds all interfaces. Use it on a trusted network only. Online rooms use the public HTTPS relay even on localhost unless the test harness intercepts requests. Pass & Play never uses the relay.

## Verify

- `npm run simulate` reports 100,000 content draws, coverage, repeated concepts and hints, category and difficulty distributions, exhaustion and process memory.
- `npm run fairness` samples 100,000 six-seat assignments for each method. Counts are descriptive. Exact ticket tests run in the deterministic suite.
- `npm test` runs the engine, data, protocol and fault-injection tests with Node's built-in test runner. Use `node --test tests/*.test.js` for test names.
- `npm run browser` requires Playwright resolvable by Node and a Chromium executable. Tested with Playwright 1.62.1 and system Chromium 156. Set `CHROMIUM` if it is outside /usr/bin/chromium. If needed, use the [official Playwright package](https://github.com/microsoft/playwright) for development only. The test starts its own loopback server on port 39127.
- `npm run check` rebuilds the import map, runs unit tests and plays typed games in 3, 6 and 12 isolated browser contexts with an in-memory relay. The 3-player game reloads all tabs. The larger games use simultaneous clues. Chromium covers all six modes online and offline. Party tests exercise 3- and 12-seat online tournaments and 3-, 6- and 12-seat local tournaments. Coverage includes lobby and ballot recovery, mode changes, neutral cards, keyboard controls, responsive layouts and reduced motion. Node tests exercise full rotations with 4, 6 and 13 participants.
- `UNDERHINT_SHOTS=artifacts/screens npm run browser` captures representative screenshots with synthetic players, prompts and an example code. The files stay out of version control.
- `PUBLIC_RELAY=1 npm run browser` explicitly contacts ppng.io with three test clients. Set `FULL_ROUND=1` as well to play through a rematch. `node tests/public.js` is a separate three-client Node smoke check. Use sparingly. These checks depend on the public relay and network policy. Keep certificate verification enabled.
- See [checkpoint](CHECKPOINT.md) for measured results and gaps.

## GitHub Pages

After review and merge, select **Settings → Pages → Deploy from a branch → main → / (root)** and save. No build step or secrets. With this public repository the expected URL is <https://mgee-dev.github.io/mgee-dev-underhint/> once Pages finishes publishing. Open it over HTTPS, create a fresh room and test a join from another device. The static client uses relative module and asset URLs and a .nojekyll file. For another static host, serve index.html, ui/, game/, net/ and assets/ with JavaScript MIME types. No test or development module is loaded by the app.

## Credits

The transport adapts ideas from [Dead Relay Online Engine 2.0](https://github.com/mgee-dev/dead-relay-play/blob/main/docs/online-engine.md). Piping Server provides a best-effort public relay at ppng.io. The original cover illustration was generated for Underhint. Anton and DM Sans are self-hosted from [Google Fonts](https://github.com/google/fonts), with [Anton](assets/anton-OFL.txt) and [DM Sans](assets/dmsans-OFL.txt) SIL Open Font License 1.1 notices. No third-party JavaScript runs in the game.
