# Development checkpoint

## Word Engine 2.0

Branch `feature/word-engine-2` starts at `af0ecf8` after Gameplay Engine PR #11. See the [content guide](docs/content.md), [counts](docs/content-counts.md), [architecture](docs/architecture.md), [rules](docs/rules.md), [security](docs/security.md) and [import map](docs/map.md).

- 3,336 words in 30 categories, 202 aliases, 302 shared hint groups, 700 related pairs, 665 Double Deception pairs with two approved hints each and 494 Odd Question pairs. Counts exclude aliases, reversals and additional hints.
- The shared selector filters by pack, category, exclusions and prompt difficulty. Defaults are All content, Mixed categories, no exclusions, Mixed prompt difficulty and Standard related hints. Only pools of at least five are selectable. Insider groups also need at least three answers after filtering.
- The host retains bounded ID, concept and hint history. Guest views never include pools or history. Game Masters still provide private content independently. Protocol v4, 12- and 16-character invitations, Gameplay, Party and Presentation rules remain in place.
- Run `npm run map` after changing data or imports. Run `npm run check` for regression tests and `npm run simulate` for descriptive selection data. No runtime dependency or external content service was added.

## Final editorial review

Reviewed the 700 related pairs and their shared hints. The editorial update passed `npm run check`, including the 88 Node tests and six-mode Chromium suite. Replaced 36 pairings, including Moose / Elk and Buffalo / Bison, and revised hints on 96 other pairs. Added regional aliases and updated affected vocabulary hint groups. The four bank totals and all category and prompt-level counts are unchanged. Pair IDs are stable. See the [correction list](docs/content.md#editorial-corrections-for-pr-12).

## Evidence

- `npm run check` passed, including map and count generation, the 88 Node tests and the Chromium suite. All six modes passed online and offline. Simulated 3-, 6- and 12-seat games, tournaments, legacy invitations, anonymous recovery, Custom rotation and responsive views from 320 to 1366 px passed.
- The deterministic suite passed again after strengthening full-category exhaustion and retained hint checks. The content tests check ID, alias, pair and question uniqueness, leak prevention, supported and empty filter intersections, old settings, projected privacy, deterministic orientation and exhaustion.
- An additional run with Everyday Life, Medium prompts and Food excluded completed 378 matches and 1,137 ballots at mode minimums and 12 players. It checked 33,264 player views for validity and privacy. The largest serialized view in this run was 22,547 bytes.
- [100,000 draws](docs/content-simulation.json) covered every entry. Zero adjacent concept or hint repeats were observed, including 55,134 cross-mode transitions. The 25-entry Sports trio pool drew each pair 77–82 times in 2,000 selections. The largest sampled serialized history was 35,886 bytes. See the content guide for memory measurements and test design.
- Two additional mixed-build, three-client Chromium rooms using the loopback relay retained private cards through reload and reached voting. One upgraded a previous v4 host mid-match. The other kept a previous v4 guest in a filtered room. Older clients can show fallback labels until refreshed.
- Earlier simultaneous cold loads of 12 browser contexts timed out against the Python loopback server. The harness now loads static modules three contexts at a time before creating the room. All clients still join and play together.

## Follow-up

Editorial difficulty and semantic balance need feedback from real groups. The public library can be inspected. Live relay performance, physical devices, Safari and Firefox remain unverified for this change. No merge or deployment.
