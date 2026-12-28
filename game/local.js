import { emptyRoom, player, check, clean, defaults } from './room.js'
import { action, apply, project } from './engine.js'
import { random } from './roles.js'
import { modes } from './modes.js'
import { customKey } from './words.js'

// Local handoffs are untimed. The authoritative clock is deliberately fixed;
// online sessions retain their existing real-time deadlines.
const clock = 0
const nameKey = (name) => name.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()

function customEntry(pool, answer, related, third) {
  const limit = pool === 'questions' ? 140 : 80
  const word = clean(answer, limit)
  const id = customKey(word)
  check(id, 'Use letters or numbers in your entry.')
  const entry = { id, word, category: 'Custom', aliases: [] }
  if (pool !== 'bank') {
    entry.other = clean(related, limit)
    const key = customKey(entry.other)
    check(
      ![word, entry.other].some((text) =>
        /\b(impost[eo]r|undercover|insider|odd question)\b/i.test(text),
      ),
      'Keep role names out of private prompts.',
    )
    check(key && key !== id, 'Enter two different prompts.')
    if (pool === 'questions') {
      check(
        [word, entry.other].every((q) => q.endsWith('?') && customKey(q).length >= 5),
        'Use two complete questions ending in ?',
      )
      return entry
    }
    check(!key.includes(id) && !id.includes(key), 'Choose two distinct words.')
    if (pool === 'pairs') return entry
  }
  entry.hint = clean(pool === 'trios' ? third : related, 48)
  const clue = customKey(entry.hint)
  check(
    clue && !clue.includes(id) && (!entry.other || !clue.includes(customKey(entry.other))),
    'The hint contains the secret word or is invalid. Choose a less direct hint.',
  )
  return entry
}

export function localGame(names, settings = {}, source = 'Random', firstMaster = null) {
  check(source === 'Random' || source === 'Custom', 'Choose a word source.')
  const custom = source === 'Custom'
  check(Array.isArray(names), 'Enter participant names.')
  const capacity = names.length - Number(custom)
  check(
    capacity >= 3 && capacity <= 12,
    custom ? 'Enter 4–13 participants including the Game Master.' : 'Enter 3–12 players.',
  )

  // Each person owns one record for the session. The engine sees only the
  // active subset, so assignment, voting and scoring all exclude the master.
  const roster = names.map((name, i) => player(!custom && i === 0 ? 'host' : 'local-' + i, name))
  check(
    new Set(roster.map((p) => nameKey(p.name))).size === roster.length,
    'Use a different name for each participant.',
  )
  const s = emptyRoom({
    ...defaults,
    ...settings,
    ...modes[settings.variant ?? 'Classic']?.fixed,
    capacity,
    clueTime: 0,
    discussion: 0,
    ...(custom ? { category: 'Random', hint: 'Related word' } : {}),
  })
  check(
    firstMaster === null ||
      (custom && Number.isInteger(firstMaster) && firstMaster >= 0 && firstMaster < roster.length),
    'Choose a Game Master from the roster.',
  )
  // Draw once per session so the results preview and the next handoff always agree.
  const first = custom ? (firstMaster ?? random(roster.length)) : 0
  const nextMaster = () => roster[(first + s.round) % roster.length]
  let shown = false
  let master
  const send = (id, type, value, entry) => apply(s, id, action(s, type, value), clock, entry)
  const start = (entry) => {
    for (const p of s.players) p.ready = true
    send(s.localController, 'start', undefined, entry)
    shown = false
  }
  function prepareRound() {
    // In the lobby s.round counts completed rounds. Hiding or retrying a
    // private entry never advances the rotation.
    master = custom ? nextMaster() : null
    s.players = roster.filter((p) => p !== master)
    s.localController = s.players[0].id
    shown = false
    if (!custom) start()
  }
  const seat = () =>
    ['Role', 'Clues', 'Voting', 'Final guess'].includes(s.phase) ? s.wait[0] : null
  const choosing = () => !!master && s.phase === 'Lobby'
  function view() {
    if (choosing())
      return { phase: 'Choose word', round: s.round + 1, handoff: !shown, name: master.name }
    const id = seat()
    const base = { phase: s.phase, round: s.round }
    if (id && !shown)
      return {
        ...base,
        handoff: true,
        name: s.players.find((p) => p.id === id).name,
      }
    const v = project(s, id || s.localController)
    delete v.deadline
    if (!id || !['Role', 'Clues'].includes(s.phase)) {
      delete v.role
      delete v.word
      delete v.hint
    }
    if (!id) v.id = null
    if (custom && s.phase === 'Results') {
      v.sessionPlayers = structuredClone(roster)
      v.master = master.name
      v.nextMaster = nextMaster().name
    }
    return { ...v, handoff: false }
  }
  prepareRound()
  return {
    view,
    reveal() {
      check((choosing() || seat()) && !shown)
      shown = true
    },
    choose(word, hint, third) {
      check(choosing() && shown, 'Reveal the Game Master screen first.')
      start(customEntry(modes[s.settings.variant].pool, word, hint, third))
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
    another() {
      check(s.phase === 'Discussion')
      send(s.localController, 'another')
      shown = false
    },
    vote() {
      check(s.phase === 'Discussion')
      send(s.localController, 'end')
      shown = false
    },
    rematch() {
      check(s.phase === 'Results')
      send(s.localController, 'rematch')
      delete s.entry
      delete s.guess
      prepareRound()
    },
  }
}
