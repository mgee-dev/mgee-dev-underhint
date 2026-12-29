import assert from 'node:assert/strict'
import test from 'node:test'
import { action, apply, project, tick } from '../game/engine.js'
import { defaults, room, add, validate } from '../game/room.js'
import { modes } from '../game/modes.js'
import { preset } from '../game/gameplay.js'
import { localGame } from '../game/local.js'
import { roleWeights, assign, nextOrder } from '../game/roles.js'
import { rotation, advanceMaster, updateRotation } from '../game/rotation.js'
import { words, normalize } from '../game/words.js'
import { hintSets } from '../game/hints.js'

function match(opts = {}, n = 4) {
  const s = room('Host', {
    ...defaults,
    capacity: n,
    final: false,
    ...opts,
    ...modes[opts.variant ?? 'Classic'].fixed,
  })
  const send = (id, type, value) => apply(s, id, action(s, type, value), 0)
  for (let i = 1; i < n; i++) {
    add(s, 'p' + i, 'Person ' + i)
    send('p' + i, 'ready', true)
  }
  send('host', 'start')
  for (const id of [...s.wait]) send(id, 'confirm')
  const pass = () => {
    assert.equal(s.phase, 'Clues')
    for (const id of s.turns) send(id, 'clue', 'Sample ' + id)
  }
  return { s, send, pass }
}
test('private decisions resolve only once, respect deadlines and reject stale or ineligible controls', () => {
  const { s, send, pass } = match({ control: 'Democratic', decisionTime: 15 })
  pass()
  assert.throws(() => send('host', 'end'))
  assert.throws(() => send('p1', 'decision', 'vote'))
  pass()
  assert.equal(s.deadline, 15000)
  for (const type of ['settings', 'end', 'another'])
    assert.throws(() => send('host', type, defaults))
  const a = action(s, 'decision', 'another')
  apply(s, 'p1', a, 0)
  assert.equal(apply(s, 'p1', a, 0), false)
  assert.throws(() => send('p1', 'decision', 'vote'))
  assert.throws(() => send('host', 'decision', 'skip'))
  assert.deepEqual(project(s, 'host').wait, ['host'])
  assert.ok(!('decisions' in project(s, 'host')))
  send('host', 'decision', 'another')
  send('p2', 'decision', 'vote')
  s.players[3].online = false
  assert.equal(tick(s, 14999), false)
  tick(s, 15000)
  assert.equal(s.pass, 3)
  s.players[3].online = true
  pass()
  assert.throws(() => apply(s, 'p1', { ...a, id: crypto.randomUUID() }, 0))
  for (const [i, id] of s.active.entries()) send(id, 'decision', i % 2 ? 'another' : 'vote')
  assert.equal(s.phase, 'Voting')
  const empty = match({ control: 'Democratic' })
  empty.pass()
  empty.pass()
  tick(empty.s, empty.s.deadline)
  assert.equal(empty.s.phase, 'Voting')
})
test('equal tickets, half weights and bounded history exclude absent players and sitting masters', (t) => {
  const ids = ['a', 'b', 'c', 'd']
  const record = {
    players: ids.slice(0, 3).map((id) => ({ id, role: id === 'a' ? 'Insider' : 'Group' })),
    master: { id: 'd' },
  }
  const history = Array(10).fill(record)
  for (const [method, expected] of [
    ['Pure Random', [1, 1, 1, 1]],
    ['Balanced', [1, 2, 2, 2]],
    ['Adaptive', [4, 12, 12, 8]],
  ]) {
    const weights = roleWeights(ids, method, ['a'], history)
    assert.deepEqual(weights, expected)
    const counts = ids.map(() => 0)
    for (let i = 0; i < weights.reduce((a, b) => a + b); i++) {
      t.mock.method(crypto, 'getRandomValues', (b) => b.fill(i), { times: 1 })
      counts[ids.indexOf(assign(ids, 1, ['a'], method, history)[0])]++
    }
    assert.deepEqual(counts, expected)
    assert.equal(new Set(assign(ids, 3, ['a'], method, history)).size, 3)
  }
  assert.deepEqual(roleWeights(ids, 'Adaptive', [], [record]), [7, 9, 9, 8])
  assert.deepEqual(
    roleWeights(ids, 'Adaptive', [], [...Array(10).fill({ players: [] }), record]),
    [8, 8, 8, 8],
  )
})
test('fixed, rotating and random orders cover every surviving seat exactly once', (t) => {
  const active = ['a', 'b', 'd']
  assert.deepEqual(nextOrder(active, ['a', 'b', 'c', 'd'], 'Fixed'), active)
  assert.deepEqual(nextOrder(active, ['a', 'b', 'c', 'd'], 'Rotating'), ['b', 'd', 'a'])
  t.mock.method(crypto, 'getRandomValues', (b) => b.fill(0), { times: 2 })
  assert.deepEqual(nextOrder(active, active, 'Randomised'), ['b', 'd', 'a'])
  for (const order of ['Fixed', 'Rotating', 'Randomised']) {
    const { s, pass, send } = match({ variant: 'Last Standing', order, control: 'Democratic' }, 6)
    const ordinary = s.active.find((id) => !s.spies.includes(id))
    pass()
    pass()
    for (const id of s.active) send(id, 'decision', 'vote')
    for (const id of s.active) send(id, 'vote', id === ordinary ? s.spies[0] : ordinary)
    assert.deepEqual([...s.turns].sort(), [...s.active].sort())
    assert.ok(!s.turns.includes(ordinary))
    assert.throws(() => send(ordinary, 'clue', 'sample'))
    pass()
    assert.throws(() => send(ordinary, 'decision', 'vote'))
  }
})
test('anonymous projections reveal only own eligibility, then one authorless shuffle through results', (t) => {
  const { s, send, pass } = match(
    { system: 'Simultaneous', mode: 'Typed', anonymous: true, control: 'Automatic' },
    3,
  )
  send('p2', 'clue', 'Alpha 1')
  const v = project(s, 'p1')
  assert.deepEqual(v.clues, [[]])
  assert.deepEqual(v.wait, ['p1'])
  assert.equal(v.turns, undefined)
  assert.deepEqual(project(s, 'p2').wait, [])
  send('host', 'clue', 'Alpha 2')
  t.mock.method(crypto, 'getRandomValues', (b) => b.fill(0), { times: 2 })
  send('p1', 'clue', 'Alpha 3')
  const shuffled = [{ text: 'Alpha 2' }, { text: 'Alpha 3' }, { text: 'Alpha 1' }]
  assert.deepEqual(project(s, 'host').clues[0], shuffled)
  pass()
  for (const id of s.active)
    send(
      id,
      'vote',
      s.active.find((x) => x !== id),
    )
  for (const id of s.order) assert.deepEqual(project(s, id).clues[0], shuffled)
  assert.equal(s.phase, 'Results')
})
test('tagged hints match real bank entries, avoid aliases and offer multiple possible answers', () => {
  for (const [category, Easy, Hard, answers] of hintSets) {
    assert.ok(answers.length >= 2)
    for (const word of answers) {
      const entry = words.find((w) => w.category === category && w.word === word)
      for (const level of ['Easy', 'Hard']) {
        const hint = level === 'Easy' ? Easy : Hard
        assert.ok(entry.tiers[level].includes(hint))
        assert.ok(hint)
        for (const alias of [entry.word, ...entry.aliases])
          assert.ok(!normalize(hint).includes(normalize(alias)), word)
      }
    }
  }
  for (const difficulty of ['Easy', 'Standard', 'Hard', 'Blind']) {
    const { s } = match({ difficulty })
    const spy = project(s, s.spies[0])
    assert.equal(spy.word, undefined)
    assert.equal(!!spy.hint, difficulty !== 'Blind')
  }
  for (const opts of [
    { difficulty: 'Easy', category: 'Missing' },
    { hint: 'Category only', difficulty: 'Hard' },
    { variant: 'The Insider', difficulty: 'Blind', final: false },
    { anonymous: true },
    { quick: true, mode: 'Spoken' },
    { autoRounds: 1 },
  ])
    assert.throws(() => validate({ ...defaults, ...opts }, 3))
})
test('runoff, immediate draw and extra pass are bounded and draw only among leaders', () => {
  for (const tie of ['Runoff', 'Random draw', 'Another pass', 'Mode default']) {
    const { s, send, pass } = match({ tie, control: 'Automatic' })
    pass()
    pass()
    const tieVote = () => {
      for (const id of s.active) send(id, 'vote', ['host', 'p2'].includes(id) ? 'p1' : 'host')
    }
    tieVote()
    if (tie === 'Another pass') {
      assert.equal(s.pass, 3)
      assert.equal(s.party.completed, 0)
      pass()
      tieVote()
    }
    if (tie === 'Runoff') {
      assert.deepEqual([...s.candidates].sort(), ['host', 'p1'])
      assert.throws(() => send('host', 'vote', 'p2'))
      tieVote()
    }
    assert.equal(s.phase, 'Results')
    assert.equal(s.party.completed, 1)
    if (tie === 'Mode default') assert.equal(s.accused, null)
    else assert.ok(s.drawn && ['host', 'p1'].includes(s.accused))
  }
})
test('all presets produce valid settings at both roster limits, with compatible controls only', () => {
  for (const [variant, m] of Object.entries(modes)) {
    for (const capacity of [m.min, 12]) {
      for (const local of [true, false])
        for (const custom of local ? [true, false] : [false]) {
          for (const name of ['Classic Party', 'Quick Play', 'Strategic', 'Competitive']) {
            const s = preset(name, { ...defaults, variant, capacity }, local, custom)
            validate(s, capacity, local, custom)
            if (m.passes === 1) assert.equal(s.control, 'Host')
          }
        }
      const odd = m.passes === 1
      const { s, pass } = match(
        { variant, control: odd ? 'Host' : 'Automatic', autoRounds: 5, order: 'Rotating' },
        capacity,
      )
      for (let i = 0; i < (odd ? 1 : 5); i++) pass()
      assert.equal(s.phase, odd ? 'Discussion' : 'Voting')
    }
  }
  assert.throws(() => match({ variant: 'Odd Question', tie: 'Another pass' }))
})
test('shuffled cycles respect first seat, roster edits and boundary, independent draws can repeat', (t) => {
  let roster = ['a', 'b', 'c', 'd'].map((id) => ({ id }))
  const r = rotation(roster, 'Shuffled', 2)
  assert.equal(r.queue[0], 'c')
  const advance = () =>
    advanceMaster(
      r,
      r.queue[0],
      roster.map((p) => p.id),
    )
  advance()
  roster = roster.filter((p) => p.id !== r.queue[0]).concat({ id: 'e' })
  updateRotation(r, roster)
  for (let cycle = 0; cycle < 5; cycle++) {
    assert.deepEqual([...r.queue, ...r.served].sort(), roster.map((p) => p.id).sort())
    do advance()
    while (r.served.length)
    assert.notEqual(r.queue[0], r.last)
  }
  for (let i = 0; i < 4; i++) {
    t.mock.method(crypto, 'getRandomValues', (b) => b.fill(i), { times: 2 })
    const draw = rotation(roster, 'Independent random')
    advanceMaster(
      draw,
      draw.queue[0],
      roster.map((p) => p.id),
    )
    assert.equal(draw.last, roster[i].id)
    assert.equal(draw.queue[0], roster[i].id)
  }
})
test('custom quick turns hide cards, protect reminders and private decisions, score once and rotate', () => {
  const game = localGame(
    ['A', 'B', 'C', 'D'],
    { mode: 'Spoken', quick: true, control: 'Democratic', final: false },
    'Custom',
    1,
    3,
    'Shuffled',
  )
  game.reveal()
  game.choose('Lantern', 'Glow')
  for (let i = 0; i < 3; i++) {
    game.reveal()
    game.advance()
  }
  const shared = game.view()
  assert.doesNotMatch(JSON.stringify(shared), /Lantern|Glow|Imposter|Ordinary/)
  assert.throws(() => game.remind('local-1'))
  game.remind(shared.wait[0])
  assert.ok(game.view().handoff)
  assert.throws(() => game.spoken())
  game.reveal()
  assert.ok(game.view().role)
  game.resume()
  assert.deepEqual(game.view(), shared)
  for (let i = 0; i < 6; i++) game.spoken()
  assert.throws(() => game.vote())
  game.startDecisions()
  for (let i = 0; i < 3; i++) {
    assert.ok(game.view().handoff)
    assert.notEqual(game.view().name, 'B')
    game.reveal()
    game.advance('vote')
  }
  for (let i = 0; i < 3; i++) {
    assert.ok(game.view().handoff)
    game.reveal()
    game.advance(shared.active.find((x) => x !== game.view().id))
  }
  const result = game.view()
  assert.equal(result.party.completed, 1)
  assert.equal(result.sessionPlayers[1].rounds, 0)
  assert.notEqual(result.nextMaster, 'B')
  game.rematch()
  assert.equal(game.view().name, result.nextMaster)
})
