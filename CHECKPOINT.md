# Development checkpoint

## Gameplay Engine 4.0

Branch `feature/gameplay-engine-4` starts at `6e4c164` after Party Engine PR #10. See [architecture](docs/architecture.md), [rules](docs/rules.md), [security](docs/security.md) and the [generated dependency map](docs/map.md).

All six modes share validated settings and editable presets. Defaults retain Host discussion, two mandatory word passes, Balanced assignment, fixed order after the opening shuffle, Standard hints, attributed clues, mode-specific ties, private local turns and Ordered rotation. Odd Question retains one answer. Easy and Hard use 81 tagged entries in Animals, Food and Countries. Anonymous passes drop author IDs before publication. Discussion choices use stage-bound actions with the existing encrypted receipt and recovery machinery. The host can inspect incoming activity.

Protocol and tab checkpoints are v4. Version 3 cannot safely interpret new commands or anonymous views. Finish old rooms before updating and create a fresh room after all clients refresh. Both 12- and 16-character invitations work with compatible peers.

## Verification

`npm run check` passed with the generated map, Node suite, and Chromium games in all six modes online and offline. The browser suite verified decision recovery, anonymous passes, private reminders, presentation and reduced motion.


- All 82 Node tests passed, including exact ticket weights, dropped acknowledgements during dual recovery, private projections, order, roster edits, rotation cycles, retries, payload bounds and scoring.
- Chromium used a simulated relay for 3, 6 and 12 players, legacy invitations and multi-mode tournaments. Local checks covered black handovers, 3 and 12 active Custom seats and tournaments at 375, 768 and 1280 px. Additional 320 px setup checks passed all 48 preset, mode and controller combinations.
- Two additional 12-person local sessions each completed 24 Custom and two Random games across all six modes. Shuffled completed two full cycles with no repeat at the boundary. Independent random and Shuffled preserved per-seat match and master totals.
- A separate engine simulation ran 378 matches in three-match tournaments at mode minimums and 12 players with anonymous clues, Adaptive assignment, compatible control and tie combinations, missing decisions and empty ballots. It completed 1,176 ballots and validated 33,333 live player projections. Peak serialized view was 22,538 bytes in that run.
- `npm run fairness` sampled one opponent among six eligible seats 100,000 times per method. Each row lists counts in seat order and immediate repeats out of 99,999 transitions. Random samples are diagnostic. CI asserts exact ticket allocation.

| Method | Seat counts | Repeats |
|---|---|---|
| Pure Random | 16,735 / 16,576 / 16,465 / 16,685 / 16,673 / 16,866 | 16,724 |
| Balanced | 16,872 / 16,650 / 16,478 / 16,623 / 16,773 / 16,604 | 9,089 |
| Adaptive | 16,741 / 16,648 / 16,600 / 16,656 / 16,766 / 16,589 | 14,177 |

## Remaining checks

Live relay behaviour, physical devices, Firefox and Safari remain unverified for this change. Hint difficulty is editorial. Further categories need reviewed sets. Review before merge. No deployment.
