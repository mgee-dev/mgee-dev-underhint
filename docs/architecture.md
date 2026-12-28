# Architecture and multiplayer protocol

## Ownership

Native ES modules run in each browser. The host is the sole authority. game/room.js validates seats and settings. game/engine.js applies actions, evaluates host-clock deadlines and builds an allowlisted view. The role, clue, word and scoring modules own their respective rules. ui/main.js converts local events to commands. ui/screens.js renders the same projected shape on both sides. Browser preferences use local storage. Recovery uses session storage scoped by site path.

The state machine runs Lobby → Role → Clues → Discussion → Voting → optional Final guess → Results → Lobby. A revision increases with mutations. A stage counter changes at phase boundaries, settings changes and each new clue turn or pass. Concurrent votes, ready checks and submissions may share a prior revision within one stage. A future revision, wrong stage, invalid seat, wrong role, invalid command, out-of-turn action or duplicate vote cannot commit. Each action has a UUID. The host keeps the most recent 128 accepted IDs per seat and validates phase rules independently. The synchronous transition to Results scores once.

## Joining

Protocol v1 uses HTTPS Piping Server at ppng.io. One GET pairs with one POST. The browser omits cookies, cache and referrer, disallows redirects and bounds frame reads to 64 KiB. Both ends drain POST status streams. No room code is placed in a URL. SHA-512 over domain-separated secret material provides separate path and AES key bytes.

The host creates 80 random bits encoded in 16 unambiguous characters. Guests send an encrypted hello on the shared rendezvous lane with a fresh 128-bit nonce, an ephemeral P-256 public key, a nickname and a version. The host validates the version and reserves a seat. The encrypted nonce-specific reply contains its public key and a random seat ID or an error. Duplicate hellos reuse the reservation. The two endpoints derive a 256-bit capability via ECDH and HKDF-SHA256 bound to the code and nonce. Subsequent traffic is independent of other seats. Possession of the invitation authenticates bootstrap participation, not real identity. See [security](security.md).

## Delivery and reconciliation

Each pair has separate up and down data paths and separate receipt paths. AES-256-GCM uses a fresh 96-bit IV and authenticates the channel path as additional data. Sequence, random frame ID, version and payload are inside the encrypted envelope. Accept only the next number. A repeat of the last number gets a receipt without reapplying the command. Receipts match the number and frame ID. The receiver saves state before issuing the receipt. A transport receipt confirms processing, while the next authoritative snapshot reports application acceptance or a private error.

Each sender keeps one active numbered frame and one superseding pending frame. New snapshots coalesce. Guests keep only one outstanding action, retaining it separately for recovery. Writes wait up to 11 seconds, receipts 13 seconds, reads 26 seconds. Failures retry with jittered exponential backoff capped at 7.5 seconds. Independent tasks prevent one missing guest from holding up a broadcast. An idle host sends a heartbeat after 12 seconds. Action traffic is limited to 10 per guest per five seconds.

After 30 seconds without contact, mark the peer offline or show reconnecting. Refresh restores pending transfers, sequence counters and the authoritative host room or the last private guest view. A guest sends a fresh sync tag and waits for its echo in an authoritative view before enabling controls. A still-unresolved command can be resubmitted with its original ID. Web Locks prevent simultaneous use of a copied tab checkpoint where supported.

An unanswered join expires after 90 seconds. Guest recovery expires after 10 minutes without authenticated traffic. Host rooms last four hours. Retired channels stop after a short grace period. Explicit leave clears local recovery. Closing the host, background throttling or losing browser storage may interrupt or end play. There is no migration.

## Development navigation

Run npm run map after structural changes. npm run check does this automatically. The [import index](map.md) is generated locally. The Graphify MCP workspace requires its own connected GitHub installation. When available, follow AGENTS.md to index the connected repository and compare graph commit metadata before relying on it. Neither Graphify nor Context Mode is a runtime dependency.
