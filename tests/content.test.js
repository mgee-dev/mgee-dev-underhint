import test from 'node:test'
import assert from 'node:assert/strict'
import { banks, pairs } from '../game/content.js'
import { modes } from '../game/modes.js'
import { defaults, validate, room, add } from '../game/room.js'
import { categories, normalize } from '../game/words.js'
import { eligible, packs, prompts, minimumPool, fitContent } from '../game/filters.js'
import { selectContent, historyLimit } from '../game/selection.js'
import { issues } from '../tools/validate.js'
import { action, apply, project } from '../game/engine.js'
import { packView, unpackView, upgradeRoom } from '../net/content.js'

test('canonical vocabulary, aliases, IDs, shared hints and question pairs pass structural checks', () => {
  assert.deepEqual(issues(), [])
  for (const [key, n] of Object.entries({ bank: 3000, pairs: 600, trios: 600, questions: 400 }))
    assert.ok(banks[key].length >= n)
  const [a, b] = pairs
  const broken = issues({
    ...banks,
    pairs: [a, { ...a, word: a.other, other: a.word }, { ...b, hints: [b.other] }],
    trios: [{ ...b, hints: [] }],
    questions: [{ ...banks.questions[0], other: 'Broken', category: null }],
  })
  for (const reason of [
    'reversed',
    'ID',
    'exposed answer',
    'Double Deception',
    'format',
    'metadata',
  ])
    assert.ok(broken.some((x) => x.includes(reason)))
})
test('every pack, category and prompt intersection is playable or rejected by the host', () => {
  for (const [variant, mode] of Object.entries(modes)) {
    for (const pack of Object.keys(packs))
      for (const category of ['Random', ...categories])
        for (const prompt of prompts) {
          const s = { ...defaults, variant, pack, category, prompt, ...mode.fixed }
          const pool = eligible(mode, s)
          if (pool.length < minimumPool) {
            assert.throws(() => validate(s, mode.min))
            continue
          }
          validate(s, mode.min)
          for (const e of pool) {
            assert.ok(packs[pack].includes(e.category))
            assert.ok(category === 'Random' || category === e.category)
            assert.ok(prompt === 'Mixed' || prompt === e.level)
            if (pack === 'Challenging Concepts') assert.equal(e.level, 'Hard')
          }
          const e = selectContent(mode, s, { used: [] }, () => 0)
          assert.equal(e.id, pool[0].id)
        }
  }
  for (const excluded of [categories, ['Food', 'Food'], ['bogus'], null, 'Sports'])
    assert.throws(() => validate({ ...defaults, excluded }, 3))
  const invalid = { ...defaults, category: 'Sports', pack: 'Geography' }
  assert.throws(() => selectContent(modes.Classic, invalid, { used: [] }))
  validate(fitContent(modes.Classic, invalid, false), 3)
})
test('Insider groups remain shared after filtering, prompt and hint difficulty are independent', () => {
  for (const prompt of prompts)
    for (const difficulty of ['Easy', 'Standard', 'Hard', 'Blind']) {
      for (const variant of ['Classic', 'Last Standing', 'The Insider']) {
        const m = modes[variant]
        const s = {
          ...defaults,
          variant,
          prompt,
          difficulty,
          excluded: ['Animals', 'Cities'],
          ...m.fixed,
        }
        if (variant === 'The Insider' && difficulty === 'Blind') {
          assert.throws(() => validate(s, 3))
          continue
        }
        validate(s, 3)
        const pool = eligible(m, s)
        assert.ok(pool.every((e) => !s.excluded.includes(e.category)))
        const selected = selectContent(m, s, { used: [] }, () => 0)
        assert.equal(selected.word, pool[0].word)
        assert.equal(!!selected.hint, difficulty !== 'Blind')
        if (variant === 'The Insider')
          assert.ok(pool.filter((e) => e.tiers[difficulty].includes(selected.hint)).length >= 3)
        if (selected.hint) {
          const alternative = selectContent(
            m,
            s,
            { used: [], recent: { concepts: [], hints: [selected.hint] } },
            () => 0,
          )
          assert.notEqual(alternative.hint, selected.hint)
        }
      }
    }
})
test('both orientations share a stable ID, concepts, and a single session history', () => {
  for (const variant of ['Odd Question', 'Undercover', 'Double Deception']) {
    const mode = modes[variant]
    const first = selectContent(mode, defaults, { used: [] }, () => 0)
    let n = 0
    const other = selectContent(mode, defaults, { used: [] }, () => (n++ === 1 ? 1 : 0))
    assert.deepEqual([first.id, first.word, first.other], [other.id, other.other, other.word])
  }
  const state = { used: [] }
  const pair = selectContent(modes.Undercover, defaults, state, () => 0)
  const next = selectContent(modes['Double Deception'], defaults, state, () => 0)
  assert.notEqual(next.id, pair.id)
  const word = selectContent(modes.Classic, { ...defaults, category: 'Drinks' }, state, () => 0)
  assert.ok(![pair.word, pair.other].includes(word.word))
  assert.ok(state.recent.concepts.includes(normalize(pair.other)))
})
test('narrow pools reopen oldest entries without resetting history, recover deterministically', () => {
  const m = modes['Odd Question']
  const s = { ...defaults, category: 'Drinks' }
  const pool = eligible(m, s)
  assert.ok(pool.length >= minimumPool && pool.length < 24)
  const state = { used: [] }
  const draw = (st) => selectContent(m, s, st, () => 0)
  const ids = pool.map(() => draw(state).id)
  assert.equal(new Set(ids).size, pool.length)
  const restored = JSON.parse(JSON.stringify(state))
  assert.equal(draw(state).id, ids[0])
  assert.equal(draw(restored).id, ids[0])
  for (let i = 0; i < 1000; i++) assert.notEqual(state.used.at(-1), draw(state).id)
  assert.ok(
    state.used.length <= historyLimit &&
      state.recent.concepts.length <= 24 &&
      state.recent.hints.length <= 32,
  )
})
test('protocol 4 metadata round trip, legacy defaults and projections with no history or alternative prompt', () => {
  const s = room('Host', {
    ...defaults,
    variant: 'Double Deception',
    prompt: 'Medium',
    pack: 'Everyday Life',
    excluded: ['Food'],
    final: false,
  })
  for (let i = 1; i < 6; i++) {
    add(s, 'p' + i, 'Guest ' + i)
    s.players[i].ready = true
  }
  apply(s, 'host', action(s, 'start'), 0)
  for (const id of s.order) {
    const view = project(s, id),
      wire = packView(view)
    assert.deepEqual(unpackView(wire), view)
    assert.ok(!('pack' in wire.settings))
    for (const key of ['entry', 'other', 'used', 'recent', 'tiers', 'hints', 'concepts', 'bank'])
      assert.ok(!(key in view))
    if (s.spies.includes(id) && !s.covers.includes(id)) assert.ok(!view.word && view.hint)
    else assert.ok(!view.hint && view.word)
  }
  const { content, ...old } = packView(project(s, 'host'))
  assert.equal(unpackView(old).settings.prompt, 'Mixed')
  const restored = {
    settings: old.settings,
    party: { preferences: { Classic: old.settings } },
    used: ['p:0'],
  }
  upgradeRoom(restored)
  assert.equal(restored.settings.pack, 'All')
  assert.deepEqual(restored.party.preferences.Classic.excluded, [])
  assert.deepEqual(restored.used, ['p:0'])
})
