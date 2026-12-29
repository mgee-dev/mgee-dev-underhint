// Descriptive evidence only. The exact policies are exercised in tests/content.test.js.
import { getHeapStatistics } from 'node:v8'
import { defaults } from '../game/room.js'
import { modes } from '../game/modes.js'
import { eligible, available, packs, prompts } from '../game/filters.js'
import { banks } from '../game/content.js'
import { selectContent } from '../game/selection.js'
import { categories, normalize } from '../game/words.js'

const tally = (map, key) => (map[key] = (map[key] || 0) + 1)
const levels = {},
  cats = {},
  variants = {},
  covered = {},
  hits = {}
let draws = 0,
  immediate = 0,
  cross = 0,
  crossTrials = 0,
  repeatHints = 0,
  maxBytes = 0,
  peak = 0,
  previous = null
const start = performance.now()
function draw(state, variant, settings) {
  const m = modes[variant],
    kind = m.pool
  const e = selectContent(m, settings, state)
  const concepts = [e.word, e.other].filter(Boolean).map(normalize)
  if (previous && previous.state === state) {
    if (previous.variant !== variant) crossTrials++
    if (concepts.some((x) => previous.concepts.includes(x))) {
      immediate++
      if (previous.variant !== variant) cross++
    }
    if (e.hint && e.hint === previous.hint) repeatHints++
  }
  previous = { state, variant, concepts, hint: e.hint }
  const source = lookup.get(e.id)
  ;(covered[kind] ??= new Set()).add(e.id)
  tally(cats, source.category)
  tally(levels, source.level)
  tally(variants, variant)
  if (++draws % 100 === 0) {
    maxBytes = Math.max(maxBytes, Buffer.byteLength(JSON.stringify(state)))
    peak = Math.max(peak, getHeapStatistics().used_heap_size)
  }
  return e
}
const lookup = new Map(
  Object.values(banks)
    .flat()
    .map((e) => [e.id, e]),
)
// Unfiltered independent sessions for coverage. The small difference in per-item
// visits in the first full cycle is guaranteed by construction.
for (const variant of ['Classic', 'Undercover', 'Double Deception', 'Odd Question']) {
  const state = { used: [] }
  const n = eligible(modes[variant], defaults).length
  for (let i = 0; i < n; i++) draw(state, variant, defaults)
}
const names = Object.keys(modes)
const configs = []
for (const variant of names)
  for (const pack of Object.keys(packs))
    for (const prompt of prompts) {
      const s = { ...defaults, variant, pack, prompt }
      if (available(modes[variant], s)) configs.push(s)
    }
for (const variant of names)
  for (const category of categories) {
    const s = { ...defaults, variant, category }
    if (available(modes[variant], s)) configs.push(s)
  }
const narrow = { ...defaults, variant: 'Double Deception', pack: 'Sports' }
const pool = eligible(modes[narrow.variant], narrow)
const state = { used: [] }
for (let i = 0; i < 2000; i++) tally(hits, draw(state, narrow.variant, narrow).id)
let mixed
for (let i = 0; draws < 100000; i++) {
  if (i % 250 === 0) mixed = { used: [] }
  const s = configs[(i * 17 + Math.floor(i / 250)) % configs.length]
  const variant = s.variant
  const difficulty = ['Easy', 'Standard', 'Hard', ...(variant === 'The Insider' ? [] : ['Blind'])]
  draw(mixed, variant, { ...s, difficulty: difficulty[i % difficulty.length] })
}
const sorted = (map) => Object.entries(map).sort()
console.log(
  JSON.stringify(
    {
      draws,
      coverage: Object.fromEntries(Object.entries(covered).map(([k, v]) => [k, v.size])),
      immediate,
      cross,
      crossTrials,
      repeatHints,
      exhaustion: {
        size: pool.length,
        draws: 2000,
        min: Math.min(...Object.values(hits)),
        max: Math.max(...Object.values(hits)),
      },
      variants,
      levels,
      categories: Object.fromEntries(sorted(cats)),
      maxBytes,
      peakSampledHeap: peak,
      peakRSSKiB: process.resourceUsage().maxRSS,
      ms: Math.round(performance.now() - start),
    },
    null,
    2,
  ),
)
