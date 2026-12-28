# Trust, security and privacy

Play with a trusted host and share the code privately. The host holds all answers, roles and votes in browser memory and its tab checkpoint. A malicious host can inspect them, choose outcomes or change deadlines. Encryption cannot prevent that. No guest is sent the host state. Each guest gets their own role, only their authorized word or hint, public progress and scores. Simultaneous clues and individual votes are withheld until their respective reveals.

The invitation is a bearer secret. Anyone with it can try to join, interfere with pairing, pose as a host during bootstrap or consume shared relay traffic. The protocol does not verify real-world identities. Independent peer keys isolate established channels. A seat is bound to its authenticated channel. Rejoining with a nickname alone cannot reclaim it. Do not share session storage, Web Crypto material or browser profiles.

All code and the word bank are public. Players can look up candidate words from hints. Chat, clue context, screen sharing, other participants and collusion can reveal answers. These are social rules. No anonymous public matchmaking, moderation or anti-cheat service is included.

The relay can observe IP addresses, timing, paths and ciphertext lengths. It can delay or drop traffic. Large rooms require many concurrent HTTPS streams. HTTP/1 connection limits, filtering, mobile background suspension and relay outages can cause delays. No uptime or delivery guarantee. Keep the host visible. If reconnecting, return to the original tab and allow retries. Refresh that tab if necessary. A fresh seat cannot take over a lost session.

Inputs are length limited and escaped for HTML. A restrictive content security policy limits network connections to the relay. There are no analytics, third-party scripts or microphone requests. Same-origin scripts, browser extensions and compromised devices remain trusted. GitHub Pages project paths under one owner can share an origin. Use a dedicated origin if unrelated scripts are untrusted. Recovery data can remain in tab storage until leave, expiry checks or browser cleanup. The nickname is stored across sessions only by opt-in.
