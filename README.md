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

## Play online

1. Select **Create room**, enter your nickname, choose a mode and review its settings. Share the 12-character room code privately using **Copy code**. Keep the host tab active.
2. Friends select **Join room**, enter the code and ready up. Lowercase letters, spaces and hyphens are accepted. The host starts when everyone is ready. Changing settings resets guest readiness.
3. Read your private card. In word games, give two rounds of subtle clues. During discussion the host can choose **Another clue round** or **Start voting**. In Odd Question, type one answer. The majority question appears with all answers when submissions close.
4. Select another player and choose **Lock vote** to confirm. You can change your selection until you lock it. In elimination games, surviving players give another round of clues after each elimination until one team wins. Select **Play again** to return to the same lobby. Standings are separate for each mode.

The newest clues appear first. A check marks a completed clue and a lock means a simultaneous submission is still private. The eye button reopens your card while you’re active. Results show who voted for whom on the final ballot and how many votes each player received. **Skip reveal** finishes the animation immediately. **Settings** offers larger text and reduced motion for both play styles. The game also respects the device’s reduced motion preference.

This presentation update retains protocol 2 and existing recovery data. Compatible rooms can still use full 16-character codes. Protocol 1 clients and saved rooms require a fresh room with updated clients.

See [rules and scoring](docs/rules.md), [architecture and protocol](docs/architecture.md), [security limits](docs/security.md) and the [module map](docs/map.md).

## Pass & Play (one device)

Choose **Pass & Play** and select any mode. Enter names and pass the phone or tablet to the person named on the black screen. Only that person should tap their name. **Hide my screen** or switching away covers the turn again. Discuss and choose the next step together. Vote privately.

**Random** uses a built-in pool. Classic, Last Standing and The Insider share 1,040 words across 17 categories. Undercover and Double Deception share 40 related word pairs with hints for Double Deception. Odd Question uses 30 question pairs.

**Custom** adds one Game Master to the active player count (7–13 total in Double Deception, 4–13 otherwise). Choose a starting name or keep **Random**. The Game Master privately supplies the prompts, sits out the entire match and earns no points. Hiding the form clears its contents. Each rematch returns the previous Game Master to play and passes a blank form to the next person in list order.

Local rounds are untimed. The local page makes no relay requests and keeps game state only in memory; reloading or leaving the page ends the session. Once loaded, it can continue without a network connection. A fresh offline page load is not guaranteed. The mode assumes players honour the handoff screen; it cannot prevent someone with access to the device or developer tools from inspecting state.

## Run locally

Use Node 22+ and Python 3. Run `npm start` in this directory, then open <http://localhost:3000/>. Use separate tabs for each seat. The game requires Web Crypto on HTTPS or localhost. HTTP on a LAN address will not work for play. Always use a static server. No npm install is required for the game or unit tests.

The development server binds all interfaces. Use it on a trusted network only. Online rooms use the public HTTPS relay even on localhost unless the test harness intercepts requests. Pass & Play never uses the relay.

## Verify

- `npm test` runs the engine, data, protocol and fault-injection tests with Node's built-in test runner. Use `node --test tests/*.test.js` for test names.
- `npm run browser` requires Playwright resolvable by Node and a Chromium executable. Tested with Playwright 1.62.1 and system Chromium 156. Set `CHROMIUM` if it is outside /usr/bin/chromium. If needed, use the [official Playwright package](https://github.com/microsoft/playwright) for development only. The test starts its own loopback server on port 39127.
- `npm run check` rebuilds the import map, runs unit tests and plays typed games in 3, 6 and 12 isolated browser contexts with an in-memory relay. The 3-player game reloads all tabs. The larger games use simultaneous clues. Chromium covers all six modes online and offline. Presentation checks include responsive layouts, keyboard mode switching, neutral cards, ballot selection, result skipping and reduced motion. Node tests exercise full rotations with 4, 6 and 13 participants.
- `UNDERHINT_SHOTS=artifacts/screens npm run browser` captures representative screenshots with synthetic players, prompts and an example code. The files stay out of version control.
- `PUBLIC_RELAY=1 npm run browser` explicitly contacts ppng.io with three test clients. Set `FULL_ROUND=1` as well to play through a rematch. `node tests/public.js` is a separate three-client Node smoke check. Use sparingly. These checks depend on the public relay and network policy. Keep certificate verification enabled.
- See [checkpoint](CHECKPOINT.md) for measured results and gaps.

## GitHub Pages

After review and merge, select **Settings → Pages → Deploy from a branch → main → / (root)** and save. No build step or secrets. With this public repository the expected URL is <https://mgee-dev.github.io/mgee-dev-underhint/> once Pages finishes publishing. Open it over HTTPS, create a fresh room and test a join from another device. The static client uses relative module and asset URLs and a .nojekyll file. For another static host, serve index.html, ui/, game/, net/ and assets/ with JavaScript MIME types. No test or development module is loaded by the app.

## Credits

The transport adapts ideas from [Dead Relay Online Engine 2.0](https://github.com/mgee-dev/dead-relay-play/blob/main/docs/online-engine.md). Piping Server provides a best-effort public relay at ppng.io. The original cover illustration was generated for Underhint. Anton and DM Sans are self-hosted from [Google Fonts](https://github.com/google/fonts), with [Anton](assets/anton-OFL.txt) and [DM Sans](assets/dmsans-OFL.txt) SIL Open Font License 1.1 notices. No third-party JavaScript runs in the game.
