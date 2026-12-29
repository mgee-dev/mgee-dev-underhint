# Word Engine 2.0

## Choosing prompts

The 30 categories include the original 17. Food and Drinks are separate topics. Geography covers landmarks and physical geography alongside the existing Countries and Cities. The Everyday Life pack includes School, Professions and Places. Fiction and fantasy is available alongside Music, Hobbies, Films, Television and other entertainment topics.

| Pool | Easy | Medium | Hard | Distinct entries |
|---|---:|---:|---:|---:|
| Words | 1,156 | 1,333 | 847 | 3,336 |
| Undercover pairs | 335 | 262 | 103 | 700 |
| Double Deception pairs | 315 | 252 | 98 | 665 |
| Odd Question pairs | 209 | 185 | 100 | 494 |

[Counts by category and difficulty](content-counts.md) are generated from the live modules. The 197 aliases are accepted alternatives for the same answers. A reversed pair counts once. Double Deception shares 665 pairs with Undercover and has 1,330 approved pair-to-hint associations. The other 35 pairs are Undercover only.

Choose **All content** or filter the shared library with General Knowledge, Everyday Life, Science and Technology, Geography, Entertainment, Sports or Challenging Concepts. The last pack selects Hard prompts across categories. The setup screen shows the remaining pool size. Mixed categories allow multiple exclusions. Single-category selection clears exclusions. Settings that would leave fewer than five eligible entries are unavailable. A trusted mode change relaxes incompatible restrictions in order of prompt level, single category, exclusions, then pack. The lobby shows the resulting settings. Direct incompatible commands are rejected.

## Editorial approach

Easy prompts favour common objects, familiar choices and concrete associations. Medium adds context, distinctions or recall. Hard includes technical concepts, subtle differences and constrained hypotheticals. A pair has its own rating because the difference between the two concepts matters. Familiarity depends on audience, region and language.

Each word belongs to one of 301 shared hint groups. Every group supplies at least two choices for each of Easy, Standard and Hard. For example, several orchard fruits fit a close reference to where they grow or a less direct reference to harvest. Some words retain extra associations from earlier releases. The Insider draws only from shared group clues and requires at least three matching answers in the **filtered** group. Blind is unavailable to the Insider. Category-only, Blind and custom games bypass ordinary related hint selection.

Related pairs should support plausible clues for both sides. A shared third-role clue requires separate approval. Question pairs should invite the same kind of response while changing the situation. Formats include objects, locations, preferences, activities, hypothetical scenarios, names, times and quantities. The host independently randomises which half is the majority prompt.

## Adding and reviewing entries

- In `game/library/words*.js` add a category, prompt level, group and array of words. Each entry is a string or a tuple containing the canonical word, accepted aliases and optional extra Standard hints. Preserve existing normalized IDs. Add aliases for regional spellings and direct equivalents.
- In `game/library/shared.js` give a group two or more authored associations at each level. Keep group hints meaningful for every member. Review the filtered Insider experience. `game/hints.js` also retains earlier close and indirect associations for compatible word games.
- In `game/library/relations.js` reference canonical answers, assign a category and difficulty and use a permanent unused `p:` ID. Leave the hint array empty until at least two associations work for both sides. Check that neither side is a synonym, spelling variant or obvious subtype of the other.
- In `game/library/questions*.js` assign a permanent unused `q:` ID. Write complete questions and try several responses that would fit either. Avoid private disclosures. Keep IDs stable when rows move and never recycle removed IDs.
- Update pack membership in `game/filters.js` when adding categories. Run `npm run map`, `npm run check` and `npm run simulate`. No generation, accounts or external calls are needed at play time.

The validator checks canonical IDs, aliases, reversed pairs, containment, near-identical spelling, hint presence and leaks, category and difficulty metadata, prompt formatting and duplicate questions. Tests cover the full pack × category × prompt grid, exclusions, empty pools, hint tiers, Insider eligibility, orientation, history and projections. Automated checks cannot establish semantic equivalence, universal recognisability, exact difficulty or fairness. Playtesting is still needed. The static library is public and players can search it. See [security limits](security.md).

## Replay and recovery

Each party tracks up to 5,000 ordered IDs shared across modes, 24 recent canonical concepts and 32 recent hints. Both sides of a related pair enter the concept window. New non-overlapping prompts take priority. When those run out, the oldest fifth of previously drawn non-overlapping entries can return. If all candidates overlap, the selector reopens the least recent overlaps and favours unused IDs within that window. It never clears unrelated history to refill one category. Hints use fresh choices first and the oldest matching choice after exhaustion.

Online host checkpoints retain this state. Guest projections exclude the history and the rest of the pool. On upgrade, a v4 history retains the old IDs and starts new concept and hint windows on the next draw. Local games preserve history in memory across rematches. Closing or reloading the local page ends the party. Custom prompts never enter the built-in history.

## Statistical verification

One `npm run simulate` run covered all four pools in 100,000 draws. It first exercised a full unfiltered sweep of each bank, then 2,000 draws from the 25-entry Sports Double Deception pool, then rotating filters in mixed parties of up to 250 draws. The sweep intentionally tests coverage. The schedule oversamples dedicated packs such as Sports, so category shares describe the test workload. They do not estimate player preferences or equal probabilities across categories.

- All 3,336 words, 700 pairs, 665 approved Double Deception pairs and 494 question pairs appeared.
- No adjacent draws in the same party repeated a concept or a hint. This includes 55,134 cross-mode transitions. The narrow pool returned each pair 78–82 times across 2,000 draws.
- Prompt levels accounted for 36,380 Easy, 36,424 Medium and 27,196 Hard draws. The [full measurements](content-simulation.json) include mode and category counts.
- This Node run took 13.444 seconds. Peak process RSS was 275,600 KiB. The largest heap sample was 167,214,088 bytes and the largest serialized draw-state sample was 35,841 bytes, measured every 100 draws. These measurements include the simulation and temporary allocations. They are separate from guest traffic and browser memory.
- Static runtime JavaScript across game, UI and network modules grew from 173,783 to 403,636 bytes. Summing individually gzipped files gives 67,741 versus 131,138 bytes, about 62 KiB extra if served with gzip. The library loads with the game so rematches need no content fetches. No runtime package was added.

Results vary with secure sampling and machine load. The automated suite checks deterministic properties rather than random frequency thresholds.
