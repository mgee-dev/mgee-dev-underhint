import { room, add, check, clean, defaults } from './room.js'
import { action, apply, project } from './engine.js'
import { normalize } from './words.js'

// Local handoffs are untimed. The authoritative clock is deliberately fixed;
// online sessions retain their existing real-time deadlines.
const clock = 0
export function localGame(names, settings = {}, setterName = null) {
  check(Array.isArray(names) && names.length >= 3 && names.length <= 12, 'Enter 3–12 players.')
  const setter = setterName === null ? null : clean(setterName, 18)
  if (setter) {
    check(!names.some(name => clean(name, 18).toLowerCase() === setter.toLowerCase()),
      'The word setter must not also be an active player.')
  }
  const s = room(names[0], {
    ...defaults, ...settings, capacity: names.length, clueTime: 0, discussion: 0,
    ...(setter ? { category: 'Random', hint: 'Related word' } : {}),
  })
  names.slice(1).forEach((name, i) => add(s, 'local-' + (i + 1), name))
  let shown = false
  const send = (id, type, value, entry) => apply(s, id, action(s, type, value), clock, entry)
  const start = (entry) => {
    for (const p of s.players) if (p.id !== 'host') send(p.id, 'ready', true)
    send('host', 'start', undefined, entry)
    shown = false
  }
  const seat = () => ['Role', 'Clues', 'Voting', 'Final guess'].includes(s.phase) ? s.wait[0] : null
  const choosing = () => !!setter && s.phase === 'Lobby'
  function view() {
    if (choosing()) return { phase: 'Choose word', round: s.round + 1, handoff: !shown, name: setter }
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
  if (!setter) start()
  return {
    view,
    reveal() { check((choosing() || seat()) && !shown); shown = true },
    choose(word, hint) {
      check(choosing() && shown, 'Reveal the word setter screen first.')
      word = clean(word, 80)
      hint = clean(hint, 48)
      check(normalize(word) && normalize(hint), 'Use letters or numbers in the word and hint.')
      check(normalize(word) !== normalize(hint), 'The hint must differ from the secret word.')
      start({ id: normalize(word), word, hint, aliases: [], category: 'Custom' })
    },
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
      shown = false
      if (!setter) start()
    },
  }
}
