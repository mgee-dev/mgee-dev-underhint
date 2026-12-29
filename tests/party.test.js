import test from 'node:test'
import assert from 'node:assert/strict'
import { action, apply, tick, project } from '../game/engine.js'
import { room, add, defaults } from '../game/room.js'
import { localGame } from '../game/local.js'
import { modes } from '../game/modes.js'
import { eligible } from '../game/party.js'
import { presence } from '../net/protocol.js'
const manual = (variant) => ({ method: 'Manual', variant })
const poll = { method: 'Democratic' }
const send = (s, id, type, value) => apply(s, id, action(s, type, value), 0)
const host = (s, type, value) => send(s, 'host', type, value)
function lobby(n = 3) {
  const s = room('A', { ...defaults, capacity: 12, final: false })
  for (let i = 1; i < n; i++) add(s, String(i), 'Guest ' + i)
  return s
}
function start(s) {
  for (const p of s.players) p.ready = true
  host(s, 'start')
  for (const id of s.order) send(s, id, 'confirm')
}
function play(s, forced) {
  start(s)
  if (forced) s.spies = [forced]
  while (s.phase !== 'Results') {
    if (s.phase === 'Clues') {
      if (s.settings.variant === 'Odd Question') send(s, s.wait[0], 'clue', 'Example')
      else send(s, s.wait[0], 'clue', null)
    } else if (s.phase === 'Discussion') s.active.includes('host') ? host(s, 'end') : tick(s, 90000)
    else if (s.phase === 'Voting') {
      const id = s.wait[0]
      const spy = s.active.find((i) => s.spies.includes(i))
      send(s, id, 'vote', id === spy ? s.active.find((i) => i !== spy) : spy)
    } else send(s, s.wait[0], 'guess', null)
  }
}
test('all ordered mode transitions isolate match state and conserve statistics', () => {
  const s = lobby(6)
  let last = 0
  for (const first of Object.keys(modes)) {
    for (const next of Object.keys(modes)) {
      for (const variant of [first, next]) {
        host(s, 'selectMode', manual(variant))
        play(s)
        const result = project(s, 'host')
        assert.equal(result.party.completed, s.round)
        assert.ok(result.party.standings.every((row) => row.total[0] === s.round))
        assert.equal(
          result.party.standings.reduce((n, p) => n + p.total[1], 0),
          last + s.players.length - s.spies.length,
        )
        last = result.party.standings.reduce((n, p) => n + p.total[1], 0)
        host(s, 'rematch')
        for (const k of [
          'entry',
          'clues',
          'spies',
          'covers',
          'votes',
          'out',
          'guess',
          'chat',
          'order',
          'master',
          'active',
          'candidates',
          'wait',
        ])
          assert.ok(!(k in s))
        const v = project(s, 'host')
        const record = v.party.records[0]
        assert.equal(record.variant, variant)
        assert.equal(record.accused, result.result.accused)
        for (const p of record.players) {
          assert.equal(p.role, result.result.roles[p.id])
          assert.equal(p.vote, result.result.votes[p.id] ?? null)
          assert.equal(p.won, !result.result.spies.includes(p.id))
        }
        assert.ok(!JSON.stringify(v.party.records).includes('"word":'))
        assert.equal(v.party.records.length <= 10, true)
        assert.equal(s.deadline, 0)
        assert.ok(!s.players[1].ready)
      }
    }
  }
  assert.equal(s.party.completed, 72)
  for (const p of project(s, 'host').party.standings)
    for (const mode of Object.keys(modes)) assert.equal(p.modes[mode][0], 12)
})
test('mode ballot is private, restricted, idempotent, stage-bound and resolves on deadline', () => {
  const s = lobby()
  const old = action(s, 'modeVote', 'Classic')
  assert.throws(() => send(s, '1', 'selectMode', poll))
  assert.throws(() => send(s, '1', 'format', 3))
  assert.throws(() => host(s, 'selectMode', manual('Double Deception')))
  host(s, 'selectMode', poll)
  assert.throws(() => apply(s, 'host', old, 0))
  assert.throws(() => add(s, 'x', 'X'))
  assert.throws(() => host(s, 'kick', '1'))
  assert.throws(() => host(s, 'start'))
  assert.throws(() => send(s, '1', 'modeVote', 'Double Deception'))
  const vote = action(s, 'modeVote', 'The Insider')
  apply(s, '1', vote, 0)
  assert.equal(apply(s, '1', vote, 0), false)
  assert.throws(() => send(s, '1', 'modeVote', 'Classic'))
  const copy = structuredClone(s)
  copy.poll.ballots['1'] = 'Classic'
  for (const p of s.players) assert.deepEqual(project(s, p.id), project(copy, p.id))
  assert.equal(project(s, '1').poll.canVote, false)
  presence(s, '2', false, 0)
  host(s, 'modeVote', 'The Insider')
  assert.ok(tick(s, 45000))
  assert.equal(s.settings.variant, 'The Insider')
  assert.equal(s.phase, 'Lobby')
  assert.ok(!s.poll)
  assert.throws(() => send(s, '1', 'modeVote', 'Classic'))
  assert.equal(apply(s, '1', vote, 45001), false)
})
test('random indexes reach each compatible choice once and ties draw only among tied modes', (t) => {
  const s = lobby()
  for (const [i, key] of eligible(3).entries()) {
    t.mock.method(crypto, 'getRandomValues', (buf) => buf.fill(i), { times: 1 })
    host(s, 'selectMode', { method: 'Random', avoid: false })
    assert.equal(s.settings.variant, key)
  }
  play(s)
  host(s, 'rematch')
  for (let i = 0; i < 20; i++) {
    host(s, 'selectMode', { method: 'Random', avoid: true })
    assert.notEqual(s.settings.variant, s.party.last)
    assert.notEqual(s.settings.variant, 'Double Deception')
  }
  for (let i = 0; i < 2; i++) {
    host(s, 'selectMode', poll)
    host(s, 'modeVote', 'Classic')
    send(s, '1', 'modeVote', 'Undercover')
    t.mock.method(crypto, 'getRandomValues', (buf) => buf.fill(i), { times: 1 })
    tick(s, 45000)
    assert.equal(s.settings.variant, ['Classic', 'Undercover'][i])
  }
})
test('offline seats do not qualify a six-seat mode, and shrinking the lobby adjusts roles', () => {
  const s = lobby(6)
  host(s, 'settings', { ...s.settings, imposters: 2 })
  play(s)
  host(s, 'rematch')
  presence(s, '1', false, 0)
  assert.throws(() => host(s, 'selectMode', manual('Double Deception')))
  host(s, 'kick', '1')
  host(s, 'kick', '2')
  assert.equal(s.settings.imposters, 1)
  start(s)
  assert.throws(() => host(s, 'kick', '3'))
})
test('custom lengths, joint champions, departed players and final lock', () => {
  const s = lobby()
  for (const n of [-1, '5', 3.2, 1000]) assert.throws(() => host(s, 'format', n))
  for (const n of [0, 5, 10, 7, 3]) host(s, 'format', n)
  for (const id of ['host', '1', '2']) {
    play(s, id)
    if (s.round !== 3) host(s, 'rematch')
    assert.throws(() => host(s, 'format', 10))
  }
  const view = project(s, 'host')
  assert.deepEqual(new Set(view.party.champions), new Set(['host', '1', '2']))
  assert.ok(view.party.standings.every((p) => p.total[1] === 2))
  assert.throws(() => host(s, 'rematch'))
  host(s, 'recap')
  assert.equal(project(s, '1').party.records.length, 3)
  assert.throws(() => host(s, 'start'))
  const other = lobby()
  play(other, '2')
  host(other, 'rematch')
  host(other, 'kick', '1')
  add(other, 'new', 'Guest 1')
  const rows = project(other, 'host').party.standings
  assert.ok(rows.find((p) => p.id === '1').left)
  assert.equal(rows.find((p) => p.id === 'new').total[0], 0)
  assert.equal(rows.find((p) => p.id === '1').total[1], 1)
})
function finishLocal(g) {
  for (let i = 0; i < 300; i++) {
    const v = g.view()
    if (v.handoff) {
      g.reveal()
      continue
    }
    if (v.phase === 'Results') return v
    if (v.phase === 'Choose word') g.choose('Ocean', 'Lake', 'Water')
    if (v.phase === 'Role') g.advance()
    if (v.phase === 'Clues') g.advance(null)
    if (v.phase === 'Discussion') g.vote()
    if (v.phase === 'Voting') g.advance(v.candidates.find((id) => id !== v.id))
    if (v.phase === 'Final guess') g.advance(null)
  }
  assert.fail('Local match did not finish')
}
test('local custom rotation pauses on random, follows IDs through changes and hides mode ballots', () => {
  const g = localGame(['A', 'B', 'C', 'D', 'E'], {}, 'Custom', 0, 4)
  assert.throws(() => g.edit('remove', 'local-2'))
  assert.equal(finishLocal(g).master, 'A')
  g.lobby()
  assert.throws(() => g.edit('rename', { id: 'local-1', name: ' ａ ' }))
  g.edit('rename', { id: 'local-1', name: 'New B' })
  g.edit('remove', 'local-2')
  g.edit('add', 'New C')
  g.edit('source', 'Random')
  g.select(manual('Undercover'))
  g.begin()
  assert.equal(finishLocal(g).master, undefined)
  g.lobby()
  g.edit('source', 'Custom')
  g.select(poll)
  assert.throws(() => g.edit('add', 'Guest'))
  for (let i = 0; i < 4; i++) {
    const black = g.view()
    assert.equal(black.phase, 'Mode vote')
    assert.notEqual(black.name, 'New B')
    assert.deepEqual(Object.keys(black).sort(), ['handoff', 'name', 'phase', 'round'])
    g.reveal()
    assert.equal(g.view().poll.cast, i)
    assert.ok(!g.view().ballots)
    g.advance('The Insider')
    assert.throws(() => g.advance('The Insider'))
  }
  assert.equal(g.view().settings.variant, 'The Insider')
  g.begin()
  const third = finishLocal(g)
  assert.equal(third.master, 'New B')
  assert.equal(third.nextMaster, 'D')
  assert.equal(third.party.standings.find((p) => p.name === 'New B').total[6], 1)
  assert.equal(third.party.standings.find((p) => p.name === 'New B').total[0], 2)
  g.lobby()
  assert.ok(!JSON.stringify(g.view()).includes('Ocean'))
  assert.equal(g.view().party.records[2].master.name, 'A')
  g.begin()
  const fourth = finishLocal(g)
  assert.equal(fourth.master, 'D')
  assert.ok(fourth.party.champions.length)
  assert.throws(() => g.rematch())
  g.lobby()
  assert.equal(g.view().phase, 'Summary')
})

test('long party churn bounds records, retained identities and projected frames', () => {
  const s = lobby(12)
  let peak = 0
  for (let cycle = 0; cycle < 5; cycle++) {
    for (const variant of Object.keys(modes)) {
      host(s, 'selectMode', manual(variant))
      play(s)
      for (const phase of ['Results', 'Lobby']) {
        if (phase === 'Lobby') host(s, 'rematch')
        const view = project(s, 'host')
        peak = Math.max(peak, Buffer.byteLength(JSON.stringify(view)))
        if (phase === 'Lobby')
          assert.ok(Buffer.byteLength(JSON.stringify(view.party.records)) <= 22 * 1024)
      }
    }
    if (cycle < 4) {
      for (const { id } of s.players.slice(1, 10)) host(s, 'kick', id)
      for (let i = 0; i < 9; i++)
        add(s, ('' + (cycle * 10 + i)).padStart(32, '0'), '界'.repeat(16) + cycle + i)
    }
  }
  const final = project(s, 'host')
  assert.equal(final.party.standings.length, 48)
  assert.ok(peak < 60 * 1024)
  host(s, 'kick', s.players[2].id)
  assert.throws(() => add(s, 'more', 'Newcomer'), /limit/)
})
