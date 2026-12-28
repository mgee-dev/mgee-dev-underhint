# Development checkpoint

## Presentation Engine 2.0

Branch `feature/presentation-engine-2` starts from main at `66f86fd` after PR #8. See [architecture](docs/architecture.md), [rules](docs/rules.md), [privacy limits](docs/security.md) and the [module map](docs/map.md).

- The six mode insignia open rules and preselected setup paths. Online and Pass & Play share native radio controls, contextual settings, private cards, the newest-first clue board, private ballots, elimination history, results and per-mode standings.
- `ui/presentation.js` uses incoming DOM only. Role timing is constant, neutral cards use the same markup and black handovers skip motion entirely. Results are skippable and controls remain live. Reduced motion works through the device or game setting.
- No engine, data, protocol, recovery, encryption or dependency changes. Protocol 2 retains compatible 12- and 16-character invitations. No deployment.

## Verification

- `npm run check` passed and regenerated the import map. All 62 Node tests and the Chromium suite passed. Browser coverage includes 3-, 6- and 12-seat simulations, legacy codes, reload during play, post-elimination recovery, departure, private handovers, custom content, rotation, results and rematches across the six modes.
- `tests/presentation.cjs` checks 320, 390, 768 and 1366 px widths, keyboard selection, neutral cards, disabled voting before selection, result skipping and reduced motion. For nine synthetic screenshots run `UNDERHINT_SHOTS=artifacts/screens npm run browser`. These captures contain no live rooms.
- Extra local stress run passed 18 full Custom matches with 13 participants across all six modes at 320, 768 and 1366 px. Long names and larger text at 320 px passed overflow, handover and ballot checks. A headless Chromium sample of 100 same-stage discussion renders with 12 seats, 24 clues and up to 40 messages measured 7 ms median and 12.9 ms p95 including layout. This excludes network and paint.

## Remaining checks

The online browser suite uses an in-memory relay. Live relay, physical keyboards and devices, Firefox and Safari remain unverified for this revision. Review the screenshots and try a real group game before release.
