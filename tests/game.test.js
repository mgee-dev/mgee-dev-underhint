import { selectContent } from '../game/selection.js'
import { modes } from '../game/modes.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { room, add, defaults, validate } from '../game/room.js'
import { apply, action, project, tick, restoreRounds } from '../game/engine.js'
import { words, normalize, categories, matches } from '../game/words.js'
import { assign, shuffle } from '../game/roles.js'
import { presence, rate } from '../net/protocol.js'
import { tally } from '../game/scoring.js'

const send = (s, id, type, value) => apply(s, id, action(s, type, value), 100)
function setup(n = 3, settings = {}) {
  const s = room('Alice', { ...defaults, ...settings })
  for (let i = 1; i < n; i++) {
    add(s, 'g' + i, 'Guest ' + i)
    send(s, 'g' + i, 'ready', true)
  }
  send(s, 'host', 'start')
  return s
}
const ordinary = (s) => s.order.filter((i) => !s.spies.includes(i))
function voteFor(s, id) {
  send(s, 'host', 'end')
  for (const seat of s.order)
    send(s, seat, 'vote', id === seat ? s.order.find((i) => i !== id) : id)
}

test('word uniqueness, aliases, hints, categories, exhaustion and cycling', () => {
  const seen = new Set()
  assert.ok(categories.length >= 30)
  assert.ok(words.length >= 3000)
  for (const w of words) {
    assert.ok(w.hints.length && w.word.trim() === w.word)
    for (const a of [w.word, ...w.aliases]) {
      const key = normalize(a)
      assert.ok(key && !seen.has(key), a)
      seen.add(key)
      assert.ok(matches(w, a.toUpperCase()))
      for (const hint of w.hints) assert.ok(hint.trim() && !normalize(hint).includes(key), a)
    }
  }
  const used = []
  const state = { used }
  const draw = () => selectContent(modes.Classic, { ...defaults, category: 'Animals' }, state)
  const size = words.filter((w) => w.category === 'Animals').length
  for (let i = 0; i < size; i++) draw()
  assert.equal(new Set(used).size, size)
  assert.notEqual(used.at(-1), draw().id)
})
test('roles and shuffles cover all seats with no duplicate roles', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
  const counts = new Map(ids.map((id) => [id, 0]))
  for (let i = 0; i < 500; i++) {
    const spies = assign(ids, 3)
    assert.equal(new Set(spies).size, 3)
    assert.deepEqual(shuffle(ids).sort(), ids)
    for (const id of spies) counts.set(id, counts.get(id) + 1)
  }
  for (const count of counts.values()) assert.ok(count > 100 && count < 320)
})
test('invalid settings, full rooms, duplicate names and host-only actions', () => {
  const s = room('Alice', { ...defaults, capacity: 3 })
  assert.throws(() => add(s, 'b', 'alice'))
  add(s, 'b', 'Bob')
  add(s, 'c', 'Carol')
  assert.throws(() => add(s, 'd', 'Dave'))
  for (const cmd of ['start', 'kick', 'settings']) assert.throws(() => send(s, 'b', cmd, 'c'))
  assert.throws(() => send(s, 'host', 'start'))
  for (const bad of [
    { capacity: 13 },
    { imposters: 4 },
    { passes: 0 },
    { passes: 1 },
    { passes: 2 },
    { passes: 3 },
    { voting: 0 },
    { mode: 'Spoken', system: 'Simultaneous' },
  ])
    assert.throws(() => validate({ ...defaults, ...bad }, 3))
  assert.throws(() => setup(4, { imposters: 2 }))
  assert.throws(() => add(setup(), 'd', 'Dave'))
})
test('only authorised private fields are projected across hint modes', () => {
  for (const hint of ['Related word', 'Category only', 'No hint']) {
    const s = setup(5, { imposters: 2, hint })
    for (const id of s.order) {
      const v = project(s, id)
      for (const k of ['entry', 'used', 'spies', 'votes', 'seen', 'result']) assert.ok(!(k in v))
      assert.ok(v.players.every((p) => !p.role && !p.word))
      if (s.spies.includes(id)) {
        assert.equal(v.word, undefined)
        assert.equal(
          v.hint,
          hint === 'Related word'
            ? s.entry.hint
            : hint === 'Category only'
              ? s.entry.category
              : undefined,
        )
      } else assert.equal(v.word, s.entry.word)
    }
  }
})
test('turn order, aliases, private rejection, replay, multiple clue rounds and discussion', () => {
  const s = setup(3, { mode: 'Typed' })
  for (const id of s.order) send(s, id, 'confirm')
  s.entry = words.find((w) => w.word === 'Rabbit')
  const [first, second] = s.order
  assert.throws(() => send(s, second, 'clue', 'test'))
  assert.throws(() => send(s, first, 'clue', true))
  const a = action(s, 'clue', 'Soft')
  apply(s, first, a, 100)
  assert.equal(apply(s, first, a, 100), false)
  assert.equal(project(s, second).clues[0][0].text, 'Soft')
  assert.throws(() => apply(s, second, { ...a, id: crypto.randomUUID() }, 100))
  while (s.phase === 'Clues') {
    const id = s.wait[0]
    if (!s.spies.includes(id)) {
      assert.throws(() => send(s, id, 'clue', 'BUN-NY!'))
      assert.throws(() => send(s, id, 'clue', 'Rabbit'))
    }
    send(s, id, 'clue', 'Forest')
  }
  assert.equal(s.clues.flat().length, 6)
  assert.throws(() => send(s, first, 'chat', 'a'.repeat(201)))
  send(s, first, 'chat', 'Hi')
  assert.equal(s.chat.length, 1)
  assert.throws(() => send(s, 'g1', 'end'))
})
test('simultaneous clues hidden until deadline, skip, private votes, tie', () => {
  const s = setup(3, { system: 'Simultaneous' })
  tick(s, s.deadline)
  const [a, b, c] = s.order
  send(s, a, 'clue', 'Sample')
  assert.throws(() => send(s, a, 'clue', 'Again'))
  assert.equal(project(s, c).clues[0][0].text, undefined)
  tick(s, s.deadline)
  assert.equal(project(s, b).clues[0][0].text, 'Sample')
  assert.equal(s.clues[0][1].text, 'Skipped')
  assert.equal(s.pass, 2)
  tick(s, s.deadline)
  assert.equal(s.phase, 'Discussion')
  tick(s, s.deadline)
  assert.throws(() => send(s, a, 'vote', a))
  send(s, a, 'vote', b)
  assert.throws(() => send(s, a, 'vote', c))
  assert.equal(project(s, b).votes, undefined)
  send(s, b, 'vote', a)
  tick(s, s.deadline)
  assert.equal(s.accused, null)
  assert.ok(s.spyWin)
  assert.equal(tally({}), null)
})
test('multiple imposters, final guesses, no double count, scoring and rematch', () => {
  for (const outcome of ['steal', 'wrong', 'timeout', 'disabled', 'miss']) {
    const s = setup(5, { imposters: 2, system: 'Simultaneous', final: outcome !== 'disabled' })
    tick(s, s.deadline)
    tick(s, s.deadline)
    tick(s, s.deadline)
    const caught = s.spies[0]
    voteFor(s, outcome === 'miss' ? ordinary(s)[0] : caught)
    if (s.phase === 'Final guess') {
      assert.throws(() => send(s, s.spies[1], 'guess', s.entry.word))
      assert.equal(project(s, caught).word, undefined)
      if (outcome === 'timeout') tick(s, s.deadline)
      else send(s, caught, 'guess', outcome === 'steal' ? s.entry.word : 'xyz')
    }
    assert.equal(s.phase, 'Results')
    assert.equal(s.spyWin, ['steal', 'miss'].includes(outcome))
    assert.equal(s.players.filter((p) => p.wins).length, s.spyWin ? 2 : 3)
    assert.equal(s.players.find((p) => p.id === caught).steals, Number(outcome === 'steal'))
    assert.equal(project(s, caught).result.word, s.entry.word)
    assert.throws(() => send(s, caught, 'guess', s.entry.word))
    tick(s, 10 ** 9)
    send(s, 'host', 'rematch')
    assert.ok(!project(s, 'host').result)
    for (const id of ['g1', 'g2', 'g3', 'g4']) send(s, id, 'ready', true)
    send(s, 'host', 'start')
    assert.equal(s.used.length, 2)
    assert.ok(s.players.every((p) => p.rounds === 1))
  }
})
test('spoken and mixed clues, disconnection and unlimited deadline', () => {
  for (const mode of ['Spoken', 'Mixed']) {
    const s = setup(3, { mode, clueTime: 0 })
    tick(s, s.deadline)
    if (mode === 'Spoken') assert.throws(() => send(s, s.wait[0], 'clue', 'typed'))
    send(s, s.wait[0], 'clue', true)
    const id = s.wait[0]
    presence(s, id, false, 100)
    assert.throws(() => send(s, id, 'clue', true))
    assert.ok(!tick(s, 200))
    assert.ok(tick(s, 30100))
    presence(s, id, true, 30101)
    send(s, s.wait[0], 'clue', mode === 'Mixed' ? 'mixed' : null)
    assert.equal(s.pass, 2)
    for (const seat of s.order) send(s, seat, 'clue', mode === 'Mixed' ? 'another' : true)
    assert.equal(s.phase, 'Discussion')
  }
})
test('per-peer action limits reset', () => {
  const peer = {}
  for (let i = 0; i < 10; i++) rate(peer, i)
  assert.throws(() => rate(peer, 20))
  rate(peer, 5010)
})

test('online action payloads cannot replace a word-bank draw', () => {
  const s = room('Alice', { ...defaults, category: 'Animals' })
  for (const id of ['bob', 'cam']) {
    add(s, id, id)
    send(s, id, 'ready', true)
  }
  const injected = { category: 'Custom', word: 'Outside the bank', hint: 'Override' }
  assert.throws(() => send(s, 'bob', 'start', injected))
  apply(s, 'host', { ...action(s, 'start', injected), localEntry: injected }, 100)
  assert.equal(s.entry.category, 'Animals')
  assert.ok(words.some(w => w.id === s.entry.id && w.word === s.entry.word))
  assert.deepEqual(s.used, [s.entry.id])
})

test('only the host can extend after two complete passes, with one transition per stage', () => {
  assert.ok(!('passes' in defaults))
  for (const system of ['Sequential', 'Simultaneous']) {
    for (const passes of [2, 6]) {
      const s = setup(5, { system, imposters: 2, mode: 'Typed', clueTime: 0 })
      const card = (id) => {
        const { role, word, hint } = project(s, id)
        return { role, word, hint }
      }
      const original = s.order.map(card)
      for (const id of s.order) send(s, id, 'confirm')
      const late = action(s, 'clue', 'Too late')
      for (let pass = 1; pass <= passes; pass++) {
        if (pass > 2) {
          assert.equal(s.phase, 'Discussion')
          assert.throws(() => send(s, 'g1', 'another'))
          const extra = action(s, 'another')
          const conflict = action(s, 'end')
          apply(s, 'host', extra, 100)
          assert.equal(apply(s, 'host', extra, 100), false)
          assert.throws(() => apply(s, 'host', conflict, 100))
        }
        if (pass > 1) assert.throws(() => apply(s, s.order[0], late, 100), /moved on/)
        assert.deepEqual(s.order.map(card), original)
        for (const id of s.order) {
          assert.equal(s.phase, 'Clues')
          assert.equal(s.pass, pass)
          assert.throws(() => send(s, 'host', 'another'))
          if (system === 'Simultaneous')
            assert.ok(project(s, id).clues.at(-1).every(c => c.text === undefined))
          assert.throws(() => send(s, 'host', 'end'))
          assert.throws(() => send(s, 'host', 'chat', 'Early'))
          assert.throws(() => send(s, 'host', 'vote', 'g1'))
          send(s, id, 'clue', 'Example ' + pass)
        }
        assert.deepEqual(s.clues[pass - 1].map((c) => c.id), s.order)
      }
      assert.equal(s.phase, 'Discussion')
      send(s, 'host', 'end')
      assert.equal(s.phase, 'Voting')
    }
  }
})

test('legacy saves retain cards and clues, and unfinished discussion resumes pass two', () => {
  const s = setup(3, { system: 'Simultaneous' })
  tick(s, s.deadline)
  for (const id of s.order) send(s, id, 'clue', 'First')
  // Model the old host snapshot after just one pass.
  s.settings.passes = 1
  s.phase = 'Discussion'
  s.clues.pop()
  s.pass = 1
  const before = structuredClone(s)
  restoreRounds(s, 500)
  assert.equal(s.phase, 'Clues')
  assert.equal(s.pass, 2)
  assert.equal(s.deadline, 30500)
  assert.deepEqual(s.entry, before.entry)
  assert.deepEqual(s.spies, before.spies)
  assert.deepEqual(s.clues[0], before.clues[0])
  assert.throws(() => apply(s, 'host', action(before, 'end'), 501))
  send(s, s.order[0], 'clue', 'Second')
  s.settings.passes = 3
  const stage = s.stage
  restoreRounds(s)
  assert.equal(s.stage, stage)
  assert.equal(s.wait.length, 2)
  assert.ok(!('passes' in s.settings))
  tick(s, s.deadline)
  const late = action(s, 'another')
  assert.throws(() => apply(s, 'host', late, s.deadline))
  assert.equal(s.phase, 'Voting')
})

test('large boards retain every pass and leave space for votes and results', () => {
  const s = setup(12, { capacity: 12, system: 'Simultaneous', final: false })
  tick(s, s.deadline)
  const finish = () => {
    for (const id of s.order) send(s, id, 'clue', 'Example' + '界'.repeat(41))
  }
  finish()
  finish()
  while (project(s, 'host').canExtend) {
    assert.ok(s.pass < 100)
    send(s, 'host', 'another')
    finish()
  }
  assert.ok(s.pass > 3)
  assert.throws(() => send(s, 'host', 'another'), /board is full/)
  for (let i = 0; i < 40; i++) send(s, 'host', 'chat', '界'.repeat(200))
  voteFor(s, s.spies[0])
  const view = project(s, 'host')
  assert.equal(view.phase, 'Results')
  assert.equal(view.clues.flat().length, s.pass * 12)
  assert.ok(Buffer.byteLength(JSON.stringify(view)) < 60 * 1024)
})
