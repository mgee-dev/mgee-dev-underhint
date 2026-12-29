import test from 'node:test'
import assert from 'node:assert/strict'
import { pairs, questions } from '../game/content.js'
import { modes, rules } from '../game/modes.js'
import { defaults, validate, add, room } from '../game/room.js'
import { action, apply, tick, project } from '../game/engine.js'
import { localGame } from '../game/local.js'
import { customKey } from '../game/words.js'
import { presence } from '../net/protocol.js'

const send = (s, id, type, value) => apply(s, id, action(s, type, value), 100)
const config = (variant, extra = {}) => ({
  ...defaults,
  capacity: 12,
  variant,
  ...modes[variant].fixed,
  ...extra,
})
function start(variant, n, extra = {}) {
  const s = room('Host', config(variant, extra))
  for (let i = 1; i < n; i++) {
    add(s, 'p' + i, 'Guest ' + i)
    send(s, 'p' + i, 'ready', true)
  }
  send(s, 'host', 'start')
  return s
}
const confirm = (s) => s.order.forEach((id) => send(s, id, 'confirm'))
function clues(s) {
  while (s.phase === 'Clues') {
    const id = s.wait[0],
      pass = s.pass
    send(s, id, 'clue', 'Sample ' + id)
    if (s.settings.system === 'Simultaneous' && s.phase === 'Clues' && s.pass === pass) {
      const v = project(s, id)
      assert.ok(v.clues.at(-1).every((c) => !('text' in c)))
      assert.ok(!v.majority)
    }
  }
  assert.equal(s.phase, 'Discussion')
}
function open(s) {
  if (s.active.includes('host')) send(s, 'host', 'end')
  else {
    assert.throws(() => send(s, 'host', 'end'))
    assert.ok(s.deadline)
    tick(s, s.deadline)
  }
}
function decide(s, target) {
  for (const id of [...s.wait])
    send(s, id, 'vote', id === target ? s.candidates.find((x) => x !== target) : target)
}
test('curated pairs are distinct, compatible by format and free of direct hints', () => {
  for (const bank of [pairs, questions]) {
    const keys = new Set()
    for (const { word: a, other: b, hints } of bank) {
      assert.notEqual(customKey(a), customKey(b))
      assert.ok(!customKey(a).includes(customKey(b)) && !customKey(b).includes(customKey(a)))
      const key = [a, b].map(customKey).sort().join('/')
      assert.ok(!keys.has(key))
      keys.add(key)
      if (hints) {
        for (const hint of hints)
          for (const word of [a, b]) assert.ok(!customKey(hint).includes(customKey(word)))
      } else assert.ok(a.endsWith('?') && b.endsWith('?'))
    }
  }
})
for (const [variant, m] of Object.entries(modes)) {
  test(variant + ' validates seats, deals privately and avoids repeats', () => {
    assert.throws(() => start(variant, m.min - 1))
    assert.throws(() => start(variant, 13))
    if (!m.guess) assert.throws(() => validate(config(variant, { final: true }), 3))
    for (const n of [m.min, 12]) {
      const s = start(variant, n)
      assert.equal(s.spies.length, m.pool === 'trios' ? 2 : 1)
      for (const id of s.order) {
        const v = project(s, id),
          spy = s.spies.includes(id)
        assert.ok(!v.spies && !v.covers && !v.result && !v.entry)
        if (['pairs', 'questions'].includes(m.pool) || (m.pool === 'trios' && v.word)) {
          assert.equal(v.role, m.pool === 'questions' ? 'Your question' : 'Your word')
          assert.equal(v.word, spy ? s.entry.other : s.entry.word)
          assert.equal(v.hint, undefined)
          assert.ok(!JSON.stringify(v).includes(spy ? s.entry.word : s.entry.other))
        } else if ((variant === 'The Insider') === spy) {
          assert.equal(v.word, s.entry.word)
          assert.equal(v.hint, undefined)
        } else {
          assert.equal(v.hint, s.entry.hint)
          assert.equal(v.word, undefined)
        }
      }
      const previous = s.entry.id
      confirm(s)
      clues(s)
      assert.equal(s.pass, m.passes)
      if (m.pool === 'questions') {
        assert.equal(project(s, s.spies[0]).majority, s.entry.word)
        assert.throws(() => send(s, 'host', 'another'))
        assert.ok(
          !JSON.stringify(
            project(
              s,
              s.order.find((x) => !s.spies.includes(x)),
            ),
          ).includes(s.entry.other),
        )
      } else {
        const card = structuredClone(s.entry)
        send(s, 'host', 'another')
        clues(s)
        assert.deepEqual(s.entry, card)
      }
      while (s.phase === 'Discussion') {
        open(s)
        decide(
          s,
          s.active.find((id) => s.spies.includes(id)),
        )
        if (s.phase === 'Clues') clues(s)
      }
      if (s.phase === 'Final guess') send(s, s.accused, 'guess', null)
      assert.equal(s.phase, 'Results')
      assert.equal(s.spyWin, false)
      assert.ok(
        s.players.every((p) => p.rounds === 1 && p.wins === Number(!s.spies.includes(p.id))),
      )
      const result = project(s, 'host').result
      assert.equal(Object.keys(result.roles).length, n)
      assert.equal(result.other, s.entry.other)
      send(s, 'host', 'rematch')
      for (const p of s.players.slice(1)) send(s, p.id, 'ready', true)
      send(s, 'host', 'start')
      assert.notEqual(s.entry.id, previous)
      assert.deepEqual(s.out, [])
      assert.equal(s.active.length, n)
      assert.equal(s.pass, 0)
    }
  })
  test(variant + ' handles wrong accusations, parity, ties and stale actions', () => {
    for (const tie of [false, true]) {
      const s = start(variant, 6, { system: 'Simultaneous', discussion: 0 })
      confirm(s)
      clues(s)
      let count = 0
      while (s.phase === 'Discussion') {
        assert.ok(++count <= 6)
        open(s)
        const stale = action(s, 'vote', s.active[0])
        if (tie) {
          const voters = [...s.wait]
          voters.forEach((id, i) => send(s, id, 'vote', voters[(i + 1) % voters.length]))
          if (m.elimination) {
            assert.equal(s.runoff, true)
            assert.throws(() => apply(s, 'host', stale, 100))
            tick(s, s.deadline)
            assert.ok(s.out.at(-1).drawn)
          }
        } else
          decide(
            s,
            s.active.find((id) => !s.spies.includes(id)),
          )
        assert.throws(() => apply(s, 'host', stale, 100))
        if (s.phase !== 'Clues') break
        assert.ok(s.players.every((p) => p.rounds === 0))
        const out = s.out.at(-1)
        assert.equal(out.role, variant === 'Last Standing' ? m.role(s, out.id) : undefined)
        assert.equal(project(s, out.id).word, undefined)
        assert.throws(() => send(s, out.id, 'clue', 'Spectator'))
        clues(s)
        assert.throws(() => send(s, out.id, 'chat', 'Spectator'))
      }
      assert.equal(s.phase, 'Results')
      if (!tie || !m.elimination) assert.equal(s.spyWin, true)
      assert.ok(s.players.every((p) => p.rounds === 1))
      assert.equal(
        s.players.filter((p) => p.wins).length,
        s.spyWin ? s.spies.length : 6 - s.spies.length,
      )
    }
  })
  test(variant + ' offline custom validation and full match with rotation', () => {
    const names = ['GM', 'A', 'B', 'C', 'D', 'E', 'F']
    const g = localGame(names, { variant, mode: 'Typed' }, 'Custom', 0)
    g.reveal()
    assert.throws(() => g.choose('Lake', 'Lake', 'Water'))
    if (m.pool === 'trios') assert.throws(() => g.choose('Lake', 'Ocean', 'An ocean'))
    if (m.pool === 'questions') assert.throws(() => g.choose('Sky', 'Blue'))
    const args = {
      bank: ['Ocean', 'Water'],
      pairs: ['Ocean', 'Lake'],
      trios: ['Ocean', 'Lake', 'Water'],
      questions: ['Which animal is the fastest?', 'Which animal is the slowest?'],
    }
    g.choose(...args[m.pool])
    for (let i = 0; i < 100 && g.view().phase !== 'Results'; i++) {
      const h = g.view()
      if (h.phase === 'Discussion') {
        assert.ok(!h.word && !h.hint && !h.role)
        g.vote()
        continue
      }
      assert.ok(h.handoff && h.name !== 'GM')
      assert.deepEqual(Object.keys(h).sort(), ['handoff', 'name', 'phase', 'round'])
      g.reveal()
      const v = g.view()
      if (v.phase === 'Voting') g.advance(v.candidates.find((x) => x !== v.id))
      else if (v.phase === 'Clues') g.advance('Sample')
      else if (v.phase === 'Final guess') g.advance(null)
      else g.advance()
    }
    const result = g.view()
    assert.equal(result.phase, 'Results')
    assert.equal(result.sessionPlayers[0].rounds, 0)
    assert.ok(result.players.every((p) => p.rounds === 1))
    g.rematch()
    assert.equal(g.view().name, 'A')
    g.reveal()
    g.choose(...args[m.pool])
    assert.equal(g.view().name, 'GM')
  })
}

test('runoff restricts targets and voters, and disconnection cannot block elimination', () => {
  const s = start('Last Standing', 5, { imposters: 2, clueTime: 0, system: 'Simultaneous' })
  confirm(s)
  clues(s)
  open(s)
  const [a, b, c, d, e] = [...s.spies, ...s.order.filter((id) => !s.spies.includes(id))]
  for (const [id, target] of [
    [a, b],
    [b, a],
    [c, b],
    [d, a],
    [e, d],
  ])
    send(s, id, 'vote', target)
  assert.deepEqual(new Set(s.candidates), new Set([a, b]))
  assert.throws(() => send(s, e, 'vote', c))
  decide(s, a)
  const gone = s.active.find((id) => id !== 'host')
  presence(s, gone, false, 100)
  for (const id of s.active.filter((id) => id !== gone)) send(s, id, 'clue', 'Sample')
  tick(s, 30100)
  assert.equal(s.phase, 'Discussion')
  open(s)
  assert.throws(() => send(s, s.out[0].id, 'vote', s.active[0]))
  tick(s, s.deadline)
  tick(s, s.deadline)
  assert.equal(s.out.length, 2)
})
test('Double Deception balance, separate standings and concealed archives', () => {
  assert.throws(() => start('Double Deception', 6, { undercover: 2 }))
  const s = start('Double Deception', 12, { undercover: 3, imposters: 2 })
  assert.equal(s.covers.length, 3)
  assert.equal(s.spies.length, 5)
  confirm(s)
  do {
    clues(s)
    open(s)
    decide(
      s,
      s.active.find((id) => !s.spies.includes(id)),
    )
  } while (s.phase === 'Clues')
  send(s, 'host', 'rematch')
  send(s, 'host', 'settings', config('Classic'))
  assert.ok(s.players.every((p) => p.rounds === 0))
  assert.ok(!JSON.stringify(project(s, 'host')).includes('history'))
  send(s, 'host', 'settings', config('Double Deception'))
  assert.ok(s.players.every((p) => p.rounds === 1))
})

test('full-size elimination match retains headroom for the final encrypted frame', () => {
  const s = room('Host', config('Last Standing', { system: 'Simultaneous' }))
  for (let i = 1; i < 12; i++) {
    const id = i.toString(16).padStart(32, '0')
    add(s, id, '界'.repeat(15) + i)
    send(s, id, 'ready', true)
  }
  send(s, 'host', 'start')
  confirm(s)
  const opponents = s.spies.slice()
  const entry = s.entry.id
  let largest = 0
  while (s.phase !== 'Results') {
    while (s.phase === 'Clues') {
      for (const id of s.active) send(s, id, 'clue', 'x' + '界'.repeat(47))
    }
    if (!s.chat.length) {
      for (let i = 0; i < 40; i++) send(s, 'host', 'chat', '界'.repeat(200))
    }
    if (s.active.includes('host') && project(s, 'host').canExtend) {
      send(s, 'host', 'another')
      continue
    }
    open(s)
    decide(
      s,
      s.active.find((id) => id !== 'host' && !s.spies.includes(id)),
    )
    assert.deepEqual(s.spies, opponents)
    assert.equal(s.entry.id, entry)
    for (const id of s.order) {
      const frame = Buffer.byteLength(JSON.stringify(project(s, id)))
      largest = Math.max(largest, frame)
    }
  }
  assert.equal(s.out.length, 10)
  assert.ok(largest < 60 * 1024)
})
