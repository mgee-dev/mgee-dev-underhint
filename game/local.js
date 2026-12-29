import { configure, fitted, pendingVoters, setLength, headcount } from './party.js'
import { archive, maxMembers, finished } from './standings.js'
import { emptyRoom, player, check, clean, defaults, validate } from './room.js'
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

export function localGame(names, settings = {}, source = 'Random', firstMaster = null, length = 0) {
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

  setLength(s, length)
  s.party.source = source
  function firstRotation(index) {
    const start = index ?? random(roster.length)
    s.party.rotation = {
      queue: [...roster.slice(start), ...roster.slice(0, start)].map((p) => p.id),
      served: [],
    }
  }
  if (custom) firstRotation(firstMaster)
  let serial = roster.length
  const nextMaster = () => roster.find((p) => p.id === s.party.rotation.queue[0])
  let shown = false
  const send = (id, type, value, entry) => apply(s, id, action(s, type, value), clock, entry)
  const start = (entry) => {
    for (const p of s.players) p.ready = true
    send(s.localController, 'start', undefined, entry)
    shown = false
  }

  function lobby() {
    check(s.phase === 'Results')
    send(s.localController, finished(s.party) ? 'recap' : 'rematch')
    s.players = roster
    s.localController = roster[0].id
    shown = false
  }
  const choosing = () => !!s.master && s.phase === 'Lobby'
  function editable() {
    check(
      s.phase === 'Lobby' && !choosing() && !finished(s.party),
      'Return to the party lobby first.',
    )
  }
  function prepareRound() {
    editable()
    const n = roster.length - Number(s.party.source === 'Custom')
    validate(s.settings, n)
    check(n >= modes[s.settings.variant].min, 'Add more active players for this mode.')
    if (s.party.source === 'Custom') s.master = nextMaster()
    s.players = roster.filter((p) => p !== s.master)
    s.localController = s.players[0].id
    shown = false
    if (!s.master) start()
  }
  function edit(type, value) {
    editable()
    const rotation = s.party.rotation
    if (type === 'source') {
      check(['Random', 'Custom'].includes(value))
      check(value === 'Custom' || roster.length <= 12, 'Remove one participant for Random content.')
      s.party.source = value
      if (value === 'Custom' && !rotation) firstRotation()
    } else if (type === 'first') {
      const index = roster.findIndex((p) => p.id === value)
      check(index >= 0 && !s.party.customPlayed && s.party.source === 'Custom')
      firstRotation(index)
    } else if (type === 'remove') {
      const index = roster.findIndex((p) => p.id === value)
      check(index >= 0 && roster.length > 3, 'Keep at least three participants.')
      archive(s, roster[index])
      roster.splice(index, 1)
      delete s.seen[value]
      if (rotation) {
        rotation.queue = rotation.queue.filter((id) => id !== value)
        rotation.served = rotation.served.filter((id) => id !== value)
        if (!rotation.queue.length) {
          rotation.queue = rotation.served
          rotation.served = []
        }
      }
    } else {
      const id = type === 'rename' ? value.id : null
      const name = clean(type === 'rename' ? value.name : value, 18)
      check(
        !roster.some((p) => p.id !== id && nameKey(p.name) === nameKey(name)),
        'Use a different name for each participant.',
      )
      if (type === 'rename') {
        const p = roster.find((p) => p.id === id)
        check(p)
        p.name = name
      } else {
        check(type === 'add' && headcount(s) < 12, 'The party is full.')
        check(roster.length + s.party.departed.length < maxMembers, 'Party roster limit reached.')
        const p = player('local-' + serial++, name)
        roster.push(p)
        rotation?.queue.push(p.id)
      }
    }
    s.localController = roster[0].id
    configure(s, fitted(s, s.settings.variant))
  }
  const seat = () =>
    s.phase === 'Mode vote'
      ? pendingVoters(s.poll)[0]
      : ['Role', 'Clues', 'Voting', 'Final guess'].includes(s.phase)
        ? s.wait[0]
        : null
  function view() {
    if (choosing())
      return { phase: 'Choose word', round: s.round + 1, handoff: !shown, name: s.master.name }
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
    if (s.master && s.phase === 'Results') {
      v.sessionPlayers = roster.map(({ history, ...p }) => structuredClone(p))
      v.master = s.master.name
      v.nextMaster = nextMaster().name
    }
    return { ...v, handoff: false }
  }
  prepareRound()
  return {
    view,
    lobby,
    edit,
    begin: prepareRound,
    select(choice) {
      editable()
      send(s.localController, 'selectMode', choice)
    },
    settings(value) {
      editable()
      check(value.variant === s.settings.variant)
      const options = {
        ...value,
        capacity: Math.max(modes[value.variant].min, headcount(s)),
        discussion: 0,
        clueTime: 0,
      }
      if (s.party.source === 'Custom')
        Object.assign(options, { category: 'Random', hint: 'Related word' })
      configure(s, options)
    },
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
      const type = {
        'Mode vote': 'modeVote',
        Role: 'confirm',
        Clues: 'clue',
        Voting: 'vote',
        'Final guess': 'guess',
      }[s.phase]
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
      check(!finished(s.party), 'Tournament complete.')
      lobby()
      prepareRound()
    },
  }
}
