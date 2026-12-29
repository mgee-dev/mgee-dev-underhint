# Architecture and multiplayer protocol

## Ownership

Native ES modules run in each browser. The host is the sole authority. game/room.js validates seats and settings. game/engine.js applies actions, evaluates host-clock deadlines and builds an allowlisted view. The role, clue, word and scoring modules own their respective rules. ui/main.js converts local events to commands. ui/screens.js renders the same projected shape on both sides. Browser preferences use local storage. Recovery uses session storage scoped by site path.

The state machine runs Lobby → Role → Clues → optional Discussion → Voting → optional Final guess → Results → Lobby. A revision increases with mutations. A stage counter changes at phase boundaries, settings changes and each new clue turn or pass. Concurrent votes, ready checks and submissions may share a prior revision within one stage. A future revision, wrong stage, invalid seat, wrong role, invalid command, out-of-turn action or duplicate vote cannot commit. Each action has a UUID. The host keeps the most recent 128 accepted IDs per seat and validates phase rules independently. The synchronous transition to Results scores once.

## Party lifecycle

`game/party.js` owns selection, the mode ballot, settings reconciliation and match cleanup. The authoritative room holds `party` alongside the live match. The party holds a match target, completed count, last game, mode preferences, historical records, departed standings and local rotation. The existing roster, room code, channels, replay lists and monotonic stage and revision counters survive a mode change.

Lobby → Mode vote → Lobby is optional. Only the controller opens a ballot. The host freezes the eligible modes and online voters, excluding the next local Game Master. A ballot stores one eligible choice per seat. Views carry the offered modes, counts and the recipient’s eligibility. The final vote or 45-second host deadline draws uniformly among the leaders, clears the ballot and resets readiness. Local play uses the same actions with a fixed clock. Joins and roster edits require Lobby.

Only Results can return a completed game to Lobby or enter the terminal Summary. Cleanup removes private cards, clues, chat, votes, timers and elimination state. The next deal can derive the previous opposing team from the most recent completed record when repeating a mode. The engine checks the completed counter before scoring. The same synchronous transition updates statistics, records the outcome and advances a Custom rotation exactly once.

`game/standings.js` sums separate per-mode counters for the current roster and freezes a compact row when a scored seat leaves. Each row uses the exported column order for matches, wins, group wins, opposition wins, correct votes, successful guesses and Game Master appearances. Lobby and Summary include per-mode details and up to 10 recent records within 22 KiB. A cap of 48 active and archived identities bounds the ledger. Results include overall rows and any champions, with no chat replay. Live matches only receive target and completed count in addition to the existing game projection. `ui/party.js` renders both controllers’ lobbies, ballots, standings and summaries.

## Presentation

Online and Pass & Play share the same native radio picker, role, clue board, ballot and results renderers in `ui/mode.js` and `ui/screens.js`. The local setup link accepts only a public mode name checked against the mode registry. No player, invitation, role or custom content goes in the link. Mode selection updates the displayed minimum and relevant settings. The engine still validates submitted settings and actions.

`ui/presentation.js` draws the six inline SVG insignia and animates incoming elements with the Web Animations API. The current mode determines the accent. Neutral cards depend only on their public mode and projected card fields. The reveal animation uses the same timing for every role. Handoffs synchronously replace the private DOM with one button, bypassing animation. The UI never takes transition snapshots. Both the system motion preference and the in-game preference disable animation.

Online renders compare the stage and revision with the previous view. Votes require a selection and an explicit lock. The current selection survives same-stage updates until submission, while a fresh stage such as a runoff gets a blank ballot. The host’s projected wait list drives progress. Only the final result projection supplies vote targets and the full role list. The reveal can finish instantly and never gates buttons, network actions or deadlines. Spectator and elimination displays use the projected active seats and elimination history, including a role only if provided.

## Game modes

`game/modes.js` defines the six variants. Each declares or inherits its minimum, fixed settings, pool, private card, role labels, opposition count, opening pass count and victory rule. The room validates capacity and the engine checks the actual starting roster. `variant` selects a game and `mode` remains the communication setting. The selector hides incompatible controls and the engine rejects incompatible settings.

The host deals once using the word bank or the pairs in `game/content.js`. Pair orientation is randomized for built-in games. Custom entries come only from the local controller. The host stores opposing IDs in `spies` and the undercover subset in `covers`. Neither set is transmitted before results. Only the mode’s private card is projected for each active seat. The UI uses the same role, ballot, elimination and results components in both play styles.

`game/gameplay.js` owns the option lists, compatibility checks and preset transformations. Only trusted form and lobby composition automatically drops incompatible options. The host validates full settings at configuration and deal time. Guests validate settings before accepting snapshots. `ui/gameplay.js` renders the same choices, help and summaries for both controllers. No preset identifier travels over the wire.

`game/roles.js` draws integer tickets without replacement using Web Crypto rejection sampling. Balanced gives the last opposing side one ticket and other seats two when repeating a mode. Pure Random assigns one each. Adaptive starts at eight. For each retained record containing this player, accumulate opposition fraction minus one if on that side, or the fraction alone otherwise. Add twice the accumulated difference rounded to the nearest integer and clamp to 4–12. A stable seat ID rather than the roster position selects history. The selected Double Deception opponents are shuffled again for their roles.

### Content selection

The [content guide](content.md) describes the authoring schema. Static ES modules in `game/library/` supply vocabulary, shared hint groups, approved pairs and questions. `game/words.js` and `game/content.js` construct canonical records once. `game/filters.js` caches at most 64 eligible lists keyed by pool, Insider status and visible filters. Cached lists reference the shared records. They contain no player state. The host validates all options and exclusions at configuration and deal time.

`game/selection.js` is the single entry point for a built-in deal. The same selector runs in Pass & Play. Normalized word IDs, persistent pair and question IDs, an ordered list of up to 5,000 used IDs, 24 recent concepts and 32 recent hints live only on the authority. A pair contributes both canonical word IDs. The selector progressively relaxes recent exclusions in a small pool. It uses the existing secure random integer sampler for a uniform choice within each eligible set, independent orientation and fresh hints. Custom entries bypass the built-in draw and history entirely.

The first 40 pair IDs and 30 question IDs retain their original v4 meanings. The normalized word IDs also survive. `net/content.js` fills missing filter defaults on recovered host settings and mode preferences. The saved deal, pending action IDs and wire sequence numbers survive unchanged. A v4 snapshot retains the old settings schema plus optional public filter metadata next to settings. Older guests ignore the extra field. New guests reconstruct and validate the settings before rendering. No new wire version, key or invitation format is required.

Word games begin with two passes. Discussion can loop through more clue passes. Odd Question uses one simultaneous typed pass and publishes the majority question after it closes. Every transition advances the stage. The engine resolves expired deadlines before commands. Host discussion opens voting on expiry. Democratic uses a separate private decision map, one stage-bound action per active ID and an online deadline. The view carries only the count and the recipient’s own eligibility. The host clears decisions before advancing. Missing answers abstain. Only a strict majority for more clues with space on the board can reopen Clues. Automatic skips discussion and uses the configured pass target subject to the board limit.

The stable deal order and active subset are separate from the current pass order. Anonymous simultaneous submissions remain in host state until the pass closes. During collection each view has an empty live pass and only its own pending status. Closure independently shuffles text-only entries once, discarding IDs. Reloads use that same stored order. Party records contain neither clues nor decisions.

## Elimination and scoring

The original shuffled order survives for board history. The active subset determines turns, voters and eligible targets. The default elimination runoff reopens voting with a fresh stage, cleared votes and restricted candidates. Another pass instead clears the ballot and schedules one extra pass followed directly by a new ballot. Both retry paths fall back to a secure draw on another tie. Immediate draw skips retries. After each elimination the engine checks victory before scheduling one more mandatory pass for survivors. The host remains authoritative even as a spectator. An eliminated online host loses discussion controls and an unlimited discussion becomes 60 seconds. The local group retains its shared controls.

The engine scores only on entry to Results. Each seat keeps separate totals per variant. During matches the scoreboard uses the current mode. Rematches redeal, clear eliminations and reset the active subset. Lobby settings changes restore the chosen mode’s standings and reset guest readiness.

The online board budget is 32 KiB with 360 bytes reserved per seat for a further full pass including JSON escaping. Elimination modes also reserve room for the remaining compulsory passes. Local boards use 256 KiB. Chat retains up to 40 messages within 18 KiB. The remaining online frame space accommodates players, private cards, eliminations, the final ballot and the encrypted transport envelope.

## Pass & Play

`game/local.js` owns an in-memory roster with stable IDs and statistics. Custom mode uses the selected roster index or draws a uniform starting index once per session with `random` from `game/roles.js`. `game/rotation.js` tracks upcoming and served Game Masters by stable ID. A completed Custom game consumes one turn. Ordered recycles the served list. Shuffled reshuffles at each boundary and swaps out a repeat starter uniformly. Independent random keeps one pending draw and allows repeats. Random games leave both lists untouched. Removing a participant updates both lists. A new participant joins the upcoming list. Only the other 3–12 records enter the engine, so regular role selection, chat, votes and scoring cannot include the Game Master. The first active seat issues local control actions. Online authority remains with the host.

At Results the local view adds a copy of the full scoreboard and names the current and next Game Masters. Rematch clears the last answer and guess before asking for a new entry. Hiding, repeating an invalid entry or changing clue passes never advances the rotation. Private handoffs expose only the phase, round, name and cover flag. The UI replaces private content with a single name button on black. Quick spoken turns use a shared view with no private card or role history. A reminder covers the screen before opening the selected active seat and never consumes a turn. Local discussion decisions similarly cover each handoff. No local game state is stored or relayed.

## Joining

Protocol v4 uses HTTPS Piping Server at ppng.io. One GET pairs with one POST. The browser omits cookies, cache and referrer, disallows redirects and bounds frame reads to 64 KiB. Both ends drain POST status streams. No room code is placed in a URL. SHA-512 over domain-separated secret material provides separate path and AES key bytes.

New hosts draw 12 characters with Web Crypto from the same 32-symbol alphabet, excluding I, O, 0 and 1. The lobby and clipboard group them as `XXXX XXXX XXXX`. Joining removes whitespace and hyphens and uppercases ASCII letters before validating the full code. Only 12 and 16 symbols are accepted.

Compatible 16-character codes are preserved in full. Joins using another protocol version are rejected before seat allocation. Incompatible tab checkpoints are cleared with a warning, including an explicit warning for unresolved actions. A pre-upgrade host and its guests must start a fresh room after updating. Version 3 clients cannot interpret anonymous boards, per-seat pending lists or discussion actions, so the wire and tab checkpoint share a new version. Within version 4, the same recovery and replay rules apply to all modes.

Guests send an encrypted hello on the shared rendezvous lane with a fresh 128-bit nonce, an ephemeral P-256 public key, a nickname and a version. The host validates the version and reserves a seat. The encrypted nonce-specific reply contains its public key and a random seat ID or an error. Duplicate hellos reuse the reservation. The two endpoints derive a 256-bit capability via ECDH and HKDF-SHA256 bound to the code and nonce. Subsequent traffic is independent of other seats. Possession of the invitation authenticates bootstrap participation, not real identity. See [security](security.md).

## Delivery and reconciliation

Each pair has separate up and down data paths and separate receipt paths. AES-256-GCM uses a fresh 96-bit IV and authenticates the channel path as additional data. Sequence, random frame ID, version and payload are inside the encrypted envelope. Accept only the next number. A repeat of the last number gets a receipt without reapplying the command. Receipts match the number and frame ID. The receiver saves state before issuing the receipt. A transport receipt confirms processing, while the next authoritative snapshot reports application acceptance or a private error.

Each sender keeps one active numbered frame and one pending slot. The host coalesces downstream views. The guest merges its latest sync tag into any queued command. A different command cannot replace that action. Active frames keep their number and frame ID through retry. Writes wait up to 11 seconds, receipts 13 seconds, reads 26 seconds. Failures retry with jittered exponential backoff capped at 7.5 seconds. Each peer has its own queues and timers. An idle host sends a heartbeat after 12 seconds. New gameplay actions are limited to 10 per guest per five seconds.

## Recovery and pending actions

The guest checkpoints one unresolved gameplay action separately from transport state. Only a valid view bearing the matching private application reply clears it. A frame receipt alone does not indicate that gameplay rules accepted a command. The host keeps the latest decision per seat, including a rejection, and echoes it in subsequent snapshots. Retrying the same ID retrieves that decision without applying the action again.

Refresh restores the authoritative host room or the last guest view and both transport counters. On guest restart or after 30 seconds without contact or an application reply, the guest sends a fresh sync tag. It keeps an already active action in flight or attaches the original pending action to the sync request, even if its old wire entry is missing. The host can restart a stalled snapshot transfer on a changed tag while preserving its frame and backoff. Controls resume only after a valid view echoes the current tag and any pending action resolves. Web Locks prevent concurrent use of a copied checkpoint where supported.

Idle traffic cannot extend guest recovery while an action or sync remains unresolved. If contact cannot be restored within the recovery window, the session ends with an explicit warning for any unconfirmed action. A lost connection cannot prove whether the host committed an action.

## Seat lifetime and departure

A join reservation needs its first authenticated sync within 90 seconds. The host marks established peers offline after 30 seconds and retires them after 10 minutes without authenticated contact. A closed channel may be purged after 60 seconds. A departed or expired player is removed from the lobby immediately. During play the seat remains offline for turn handling, voting and scoring. Returning to the lobby removes retired seats even if the peer record is already gone. Skipped clues and phase deadlines remain host-controlled.

Explicit exit clears local recovery immediately and blocks further checkpoint writes. The guest sends leave in order after outstanding actions. The host sends closure to live peers concurrently. The sender waits for receipts or one shared 2.5-second deadline before shutting down, whichever comes first. A receiver may finish the authenticated terminal receipt after local teardown. Departure is best effort. Sudden tab closure or a partition can prevent delivery, leaving normal expiry to clean up. Host rooms last four hours. Keep the host tab active. There is no migration.

## Development navigation

Run `npm run map` after structural or content changes to rebuild the dependency map and content counts. npm run check does this automatically. The [import index](map.md) is generated locally. The Graphify MCP workspace requires its own connected GitHub installation. When available, follow AGENTS.md to index the connected repository and compare graph commit metadata before relying on it. Neither Graphify nor Context Mode is a runtime dependency.
