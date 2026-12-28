import { room, add, check, clean, defaults } from './room.js'
import { action, apply, project } from './engine.js'
import { customKey } from './words.js'

// Local handoffs are untimed. The authoritative clock is deliberately fixed;
// online sessions retain their existing real-time deadlines.
const clock = 0
const nameKey = (name) => name.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()

function customEntry(answer, related) {
  const word = clean(answer, 80)
  const hint = clean(related, 48)
  const id = customKey(word)
  const clue = customKey(hint)
  check(id && clue, 'Use letters or numbers in both the secret word and the hint.')
  check(!clue.includes(id), 'The hint contains the secret word. Choose a less direct hint.')
  return { id, word, hint, aliases: [], category: 'Custom' }
}

export function localGame(names, settings = {}, masterName = null) {
  check(Array.isArray(names) && names.length >= 3 && names.length <= 12, 'Enter 3–12 players.')
  // The Game Master is a handoff name only. Never allocate a player ID.
  const master = masterName === null ? null : clean(masterName, 18)
  if (master) {
    const key = nameKey(master)
    check(
      !names.some((name) => nameKey(clean(name, 18)) === key),
      'The Game Master must not also be an active player.',
    )
  }
  const s = room(names[0], {
    ...defaults,
    ...settings,
    capacity: names.length,
    clueTime: 0,
    discussion: 0,
    ...(master ? { category: 'Random', hint: 'Related word' } : {}),
  })
  names.slice(1).forEach((name, i) => add(s, 'local-' + (i + 1), name))
  let shown = false
  const send = (id, type, value, entry) => apply(s, id, action(s, type, value), clock, entry)
  const start = (entry) => {
    for (const p of s.players) if (p.id !== 'host') send(p.id, 'ready', true)
    send('host', 'start', undefined, entry)
    shown = false
  }
  const seat = () =>
    ['Role', 'Clues', 'Voting', 'Final guess'].includes(s.phase) ? s.wait[0] : null
  const choosing = () => !!master && s.phase === 'Lobby'
  function view() {
    if (choosing())
      return { phase: 'Choose word', round: s.round + 1, handoff: !shown, name: master }
    const id = seat()
    const base = { phase: s.phase, round: s.round }
    if (id && !shown)
      return {
        ...base,
        handoff: true,
        name: s.players.find((p) => p.id === id).name,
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
  if (!master) start()
  return {
    view,
    reveal() {
      check((choosing() || seat()) && !shown)
      shown = true
    },
    choose(word, hint) {
      check(choosing() && shown, 'Reveal the Game Master screen first.')
      start(customEntry(word, hint))
    },
    hide() {
      shown = false
    },
    advance(value) {
      const id = seat()
      check(id && shown, 'Pass the device and reveal the screen first.')
      const type = { Role: 'confirm', Clues: 'clue', Voting: 'vote', 'Final guess': 'guess' }[
        s.phase
      ]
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
      if (master) {
        // Never prefill a new round or retain the previous answer in the lobby.
        delete s.entry
        delete s.guess
      } else start()
    },
  }
}
