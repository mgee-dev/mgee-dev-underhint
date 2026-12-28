# Architecture and multiplayer protocol

## Ownership

Native ES modules run in each browser. The host is the sole authority. game/room.js validates seats and settings. game/engine.js applies actions, evaluates host-clock deadlines and builds an allowlisted view. The role, clue, word and scoring modules own their respective rules. ui/main.js converts local events to commands. ui/screens.js renders the same projected shape on both sides. Browser preferences use local storage. Recovery uses session storage scoped by site path.

The state machine runs Lobby → Role → Clues → Discussion (repeat Clues → Discussion on request) → Voting → optional Final guess → Results → Lobby. A revision increases with mutations. A stage counter changes at phase boundaries, settings changes and each new clue turn or pass. Concurrent votes, ready checks and submissions may share a prior revision within one stage. A future revision, wrong stage, invalid seat, wrong role, invalid command, out-of-turn action or duplicate vote cannot commit. Each action has a UUID. The host keeps the most recent 128 accepted IDs per seat and validates phase rules independently. The synchronous transition to Results scores once.

## Clue passes

Both modes start two mandatory passes automatically. After each completed pass from the second onward the engine enters Discussion. Only the host or local controller can send `another` or `end`. Each transition advances the stage, so duplicate or competing commands cannot advance twice. The engine resolves expired deadlines first. A timed discussion opens voting on expiry.

An extra pass appends an empty board section and restores the original order with fresh deadlines. The game number, roles, word, hint, chat, roster and scores stay intact. Simultaneous play hides only the current pass until it closes. Reconnecting seats receive the same filtered board and stage.

The engine reserves 360 bytes per active seat for a complete additional pass, including JSON escaping and seat IDs. It budgets 24 KiB of serialized clues online and 256 KiB locally. Chat keeps up to 40 messages within 27 KiB, leaving space in the 64 KiB online frame for player data, results and transport metadata. When the next pass cannot fit, the board stays intact and voting remains available.

Restored hosts drop obsolete pass settings without changing in-flight stages, cards or submissions. A legacy discussion after just one pass resumes with pass two. An existing third pass finishes normally. Voting and results already in progress continue. Refresh older clients to load the new controls and progress labels.

## Pass & Play

`game/local.js` owns an in-memory roster with stable IDs and statistics. Custom mode uses the selected roster index or draws a uniform starting index once per session with `random` from `game/roles.js`. Adding the completed game count to this index modulo roster length determines both the results preview and next handoff. Only the other 3–12 records enter the engine, so regular role selection, chat, votes and scoring cannot include the Game Master. The first active seat issues local control actions. Online authority remains with the host.

At Results the local view adds a copy of the full scoreboard and names the current and next Game Masters. Rematch clears the last answer and guess before asking for a new entry. Hiding, repeating an invalid entry or changing clue passes never advances the rotation. Private handoffs expose only the phase, round, name and cover flag. The UI replaces private content with a single name button on black. No local game state is stored or relayed.

## Joining

Protocol v1 uses HTTPS Piping Server at ppng.io. One GET pairs with one POST. The browser omits cookies, cache and referrer, disallows redirects and bounds frame reads to 64 KiB. Both ends drain POST status streams. No room code is placed in a URL. SHA-512 over domain-separated secret material provides separate path and AES key bytes.

New hosts draw 12 characters with Web Crypto from the same 32-symbol alphabet, excluding I, O, 0 and 1. The lobby and clipboard group them as `XXXX XXXX XXXX`. Joining removes whitespace and hyphens and uppercases ASCII letters before validating the full code. Only 12 and 16 symbols are accepted.

Existing rooms keep all 16 characters through joins and recovery. The code is never truncated or padded. Older clients must refresh to join a new 12-character room. The wire and checkpoint versions stay unchanged.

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

Run npm run map after structural changes. npm run check does this automatically. The [import index](map.md) is generated locally. The Graphify MCP workspace requires its own connected GitHub installation. When available, follow AGENTS.md to index the connected repository and compare graph commit metadata before relying on it. Neither Graphify nor Context Mode is a runtime dependency.
