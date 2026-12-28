import { room, add, check, defaults } from './room.js'
import { action, apply, project } from './engine.js'

// Local handoffs are untimed. The authoritative clock is deliberately fixed;
// online sessions retain their existing real-time deadlines.
const clock = 0
export function localGame(names, settings = {}) {
  check(Array.isArray(names) && names.length >= 3 && names.length <= 12, 'Enter 3–12 players.')
  const s = room(names[0], {
    ...defaults, ...settings, capacity: names.length, clueTime: 0, discussion: 0,
  })
  names.slice(1).forEach((name, i) => add(s, 'local-' + (i + 1), name))
  let shown = false
  const send = (id, type, value) => apply(s, id, action(s, type, value), clock)
  const start = () => {
    for (const p of s.players) if (p.id !== 'host') send(p.id, 'ready', true)
    send('host', 'start')
    shown = false
  }
  const seat = () => ['Role', 'Clues', 'Voting', 'Final guess'].includes(s.phase) ? s.wait[0] : null
  function view() {
    const id = seat()
    const base = { phase: s.phase, round: s.round }
    if (id && !shown) return {
      ...base, handoff: true, name: s.players.find(p => p.id === id).name,
    }
    const v = project(s, id || 'host')
    delete v.deadline
    if (!id || !['Role', 'Clues'].includes(s.phase)) {
      delete v.role
      delete v.word
      delete v.hint
    }
    if (!id) v.id = null
    return { ...v, handoff: false }
  }
  start()
  return {
    view,
    reveal() { check(seat() && !shown); shown = true },
    hide() { shown = false },
    advance(value) {
      const id = seat()
      check(id && shown, 'Pass the device and reveal the screen first.')
      const type = { Role: 'confirm', Clues: 'clue', Voting: 'vote', 'Final guess': 'guess' }[s.phase]
      send(id, type, value)
      shown = false
    },
    discuss(id, text) {
      check(s.phase === 'Discussion')
      send(id, 'chat', text)
    },
    vote() {
      check(s.phase === 'Discussion')
      send('host', 'end')
      shown = false
    },
    rematch() {
      check(s.phase === 'Results')
      send('host', 'rematch')
      start()
    },
  }
}
