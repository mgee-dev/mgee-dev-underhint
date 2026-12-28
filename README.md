# Underhint

A private-room social deduction game for 3–12 players. Give clues, compare notes and find the imposter. Play entirely in text or talk outside the game. No microphone, accounts, API keys, build server or paid services.

## Play

1. Choose **Create room**, enter a nickname and optionally change the rules. Use **Copy room code** to share the 12-character code privately. It appears in three groups of four, like `XXXX XXXX XXXX`. Keep the host tab active.
2. Friends select **Join room**, enter or paste the code and ready up. Lowercase letters, spaces and hyphens are accepted. The host starts when everyone is ready. Changing room settings clears guest readiness.
3. Read your private card. Ordinary players share a secret word. Imposters receive a related hint, the category, or no hint. Tap the eye to check your card again.
4. Give a subtle clue in each of **two mandatory clue rounds**. For *Penguin*, try *Tuxedo*. The word, hint and roles stay the same. In discussion the host chooses **Another clue round** or **Start voting**. Each extra round returns to discussion and keeps the earlier clues. A discussion timer opens voting when it expires.
5. See the reveal, check the trophy for session scores and choose **Play again** to return to the lobby.

See [rules and scoring](docs/rules.md), [architecture and protocol](docs/architecture.md), [security limits](docs/security.md) and the [module map](docs/map.md).

**Joining during an update** Older rooms keep their original 16-character codes. Enter all four groups for those rooms. If your browser asks for 16 characters when joining a new room, refresh the page to load the update and try again.

## Pass & Play (one device)

Choose **Pass & Play — one device** on the home screen. Choose the word source and enter everyone’s name. Pass the phone or tablet to the person named on the black screen. Only that player should tap their name to reveal their turn. **Hide my screen** or switching away from a private turn restores the black screen. After two clue rounds the group can add another round or start voting from the shared discussion screen. Private handoffs continue for every extra clue. The Game Master stays the same until results. Results and session scores appear together. The next round keeps the same players.

**Word Source** defaults to **Random** for 3–12 players. It uses the 1,040-entry word bank and your category and hint settings.

For **Custom**, enter **4–13 participants**. Leave **First Game Master** on **Random** to draw from everyone, or pick a name. After each game, the next person in the list takes over, wrapping from the last name to the first. The Game Master taps their name on the black handoff screen, enters a secret word or phrase (up to 80 characters) and a related hint (up to 48), then selects **Lock word & pass**. Hiding the entry screen discards the draft. Only the other 3–12 players get roles, give clues, vote and earn points.

Ordinary players receive the custom word. Imposters receive only the hint. The game checks for the answer inside the hint and ordinary players’ typed clues, ignoring case, spacing, punctuation and common accents. Avoid giving it away in discussion or aloud. Results show everyone’s running totals and the next Game Master. **Next round** returns the previous Game Master to play and hands a blank private form to the next person. The rotation repeats after everyone has served once.

Local rounds are untimed. The local page makes no relay requests and keeps game state only in memory; reloading or leaving the page ends the session. Once loaded, it can continue without a network connection. A fresh offline page load is not guaranteed. The mode assumes players honour the handoff screen; it cannot prevent someone with access to the device or developer tools from inspecting state.

## Run locally

Use Node 22+ and Python 3. Run `npm start` in this directory, then open <http://localhost:3000/>. Use separate tabs for each seat. The game requires Web Crypto on HTTPS or localhost. HTTP on a LAN address will not work for play. Always use a static server. No npm install is required for the game or unit tests.

The development server binds all interfaces. Use it on a trusted network only. Online rooms use the public HTTPS relay even on localhost unless the test harness intercepts requests. Pass & Play never uses the relay.

## Verify

- `npm test` runs the engine, data, protocol and fault-injection tests with Node's built-in test runner. Use `node --test tests/*.test.js` for test names.
- `npm run browser` requires Playwright resolvable by Node and a Chromium executable. Tested with Playwright 1.62.1 and system Chromium 156. Set `CHROMIUM` if it is outside /usr/bin/chromium. If needed, use the [official Playwright package](https://github.com/microsoft/playwright) for development only. The test starts its own loopback server on port 39127.
- `npm run check` rebuilds the import map, runs unit tests and plays typed games in 3, 6 and 12 isolated browser contexts with an in-memory relay. The 3-player game reloads all tabs. The larger games use simultaneous clues. The suite also checks Random and Custom Pass & Play on phone and tablet layouts, including offline custom rounds at both roster limits. Node tests exercise full rotations with 4, 6 and 13 participants.
- `PUBLIC_RELAY=1 npm run browser` explicitly contacts ppng.io with three test clients. Set `FULL_ROUND=1` as well to play through a rematch. `node tests/public.js` is a separate three-client Node smoke check. Use sparingly. These checks depend on the public relay and network policy. Keep certificate verification enabled.
- See [checkpoint](CHECKPOINT.md) for measured results and gaps.

## GitHub Pages

After review and merge, select **Settings → Pages → Deploy from a branch → main → / (root)** and save. No build step or secrets. With this public repository the expected URL is <https://mgee-dev.github.io/mgee-dev-underhint/> once Pages finishes publishing. Open it over HTTPS, create a fresh room and test a join from another device. The static client uses relative module and asset URLs and a .nojekyll file. For another static host, serve index.html, ui/, game/, net/ and assets/ with JavaScript MIME types. No test or development module is loaded by the app.

## Credits

The transport adapts ideas from [Dead Relay Online Engine 2.0](https://github.com/mgee-dev/dead-relay-play/blob/main/docs/online-engine.md). Piping Server provides a best-effort public relay at ppng.io. The original cover illustration was generated for Underhint. Anton and DM Sans are self-hosted from [Google Fonts](https://github.com/google/fonts), with [Anton](assets/anton-OFL.txt) and [DM Sans](assets/dmsans-OFL.txt) SIL Open Font License 1.1 notices. No third-party JavaScript runs in the game.
