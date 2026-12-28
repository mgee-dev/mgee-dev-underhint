import test from 'node:test'
import assert from 'node:assert/strict'
import { localGame } from '../game/local.js'

test('any participant can start by draw or by selection, including the last seat', (t) => {
  const names = ['Alex', 'Sam', 'Cam', 'Jo']
  for (const [index, name] of names.entries()) {
    t.mock.method(crypto, 'getRandomValues', (buffer) => buffer.fill(index), { times: 1 })
    const game = localGame(names, {}, 'Custom')
    assert.equal(game.view().name, name)
    game.reveal()
    game.hide()
    assert.equal(game.view().name, name)
    assert.equal(localGame(names, {}, 'Custom', index).view().name, name)
  }
  for (const invalid of [-1, 4, 1.5, '1', NaN]) {
    assert.throws(() => localGame(names, {}, 'Custom', invalid), /from the roster/)
  }
})

for (const [size, imposters, passes, system, chosen] of [
  [4, 1, 2, 'Sequential', 3],
  [6, 2, 5, 'Sequential', 2],
  [13, 5, 2, 'Simultaneous'],
]) {
  test(size + ' participants rotate once each, keep scores and wrap around', () => {
    const names = Array.from({ length: size }, (_, i) => 'Guest ' + i)
    const game = localGame(names, { mode: 'Typed', system, imposters }, 'Custom', chosen)
    const first = chosen ?? names.indexOf(game.view().name)
    const ids = new Map()
    const totals = new Map(
      names.map((n) => [
        n,
        { rounds: 0, wins: 0, ordinary: 0, imposter: 0, correct: 0, steals: 0 },
      ]),
    )
    for (let index = 0; index <= size; index++) {
      const master = names[(first + index) % size]
      const active = names.filter((n) => n !== master)
      const [word, hint] = index % 2 ? ['東京', '日本'] : ['Ice cream', 'Summer']
      const reveal = (phase, expected) => {
        const cover = game.view()
        assert.deepEqual(cover, {
          phase,
          round: index + 1,
          handoff: true,
          name: expected ?? cover.name,
        })
        if (phase !== 'Choose word') assert.ok(active.includes(cover.name))
        game.reveal()
        return game.view()
      }
      reveal('Choose word', master)
      assert.throws(() => game.rematch())
      game.choose(word, hint)
      const spies = [],
        ordinary = []
      for (const name of active) {
        const v = reveal('Role', name)
        assert.deepEqual(
          v.players.map((p) => p.name),
          active,
        )
        assert.equal(v.order.length, active.length)
        if (v.role === 'Imposter') {
          spies.push(v.id)
          assert.equal(v.hint, hint)
          assert.ok(!JSON.stringify(v).includes(word))
        } else {
          ordinary.push(v.id)
          assert.equal(v.word, word)
          assert.equal(v.hint, undefined)
        }
        if (!ids.has(name)) ids.set(name, v.id)
        assert.equal(v.id, ids.get(name))
        game.advance()
      }
      assert.equal(spies.length, imposters)
      assert.equal(ordinary.length, active.length - imposters)
      for (let pass = 1; pass <= passes; pass++) {
        if (pass > 2) {
          game.another()
          assert.throws(() => game.another())
        }
        const seen = new Set()
        for (let i = 0; i < active.length; i++) {
          const v = reveal('Clues')
          assert.throws(() => game.vote())
          assert.equal(v.pass, pass)
          assert.ok([...ordinary, ...spies].includes(v.id))
          seen.add(v.id)
          if (ordinary.includes(v.id)) {
            assert.equal(v.word, word)
            assert.throws(() => game.advance('My clue is ' + word + '!'), /secret word/)
          } else {
            assert.equal(v.word, undefined)
            assert.equal(v.hint, hint)
          }
          if (system === 'Simultaneous')
            assert.ok(v.clues.at(-1).every((c) => c.text === undefined))
          game.advance('Test ' + i)
        }
        assert.equal(seen.size, active.length)
      }
      const excluded = ids.get(master)
      assert.throws(() => game.discuss(excluded, 'message'))
      game.vote()
      for (let i = 0; i < active.length; i++) {
        const v = reveal('Voting')
        for (const key of ['role', 'word', 'hint', 'votes', 'result']) assert.ok(!(key in v))
        assert.throws(() => game.advance(excluded))
        game.advance(v.id === spies[0] ? ordinary[0] : spies[0])
      }
      const guess = reveal('Final guess')
      assert.equal(guess.id, spies[0])
      assert.equal(guess.word, undefined)
      const steal = index % 2 === 1
      game.advance(steal ? word : 'wrong')
      const v = game.view()
      assert.equal(v.master, master)
      assert.equal(v.nextMaster, names[(first + index + 1) % size])
      assert.equal(v.result.word, word)
      assert.equal(v.result.hint, hint)
      assert.equal(v.result.steal, steal)
      assert.equal(v.result.spyWin, steal)
      assert.deepEqual(Object.keys(v.result.votes).sort(), [...spies, ...ordinary].sort())
      assert.deepEqual(
        v.sessionPlayers.map((p) => p.name),
        names,
      )
      assert.equal(new Set(v.sessionPlayers.map((p) => p.id)).size, size)
      for (const p of v.sessionPlayers) {
        if (!ids.has(p.name)) ids.set(p.name, p.id)
        assert.equal(ids.get(p.name), p.id)
        const stats = totals.get(p.name)
        if (p.name !== master) {
          stats.rounds++
          stats.correct += Number(p.id !== spies[0])
          stats.steals += Number(steal && p.id === spies[0])
          if (spies.includes(p.id) === steal) {
            stats.wins++
            stats[steal ? 'imposter' : 'ordinary']++
          }
        }
        for (const [key, value] of Object.entries(stats))
          assert.equal(p[key], value, p.name + ' ' + key)
      }
      game.rematch()
    }
  })
}
