import { assign, shuffle } from './roles.js'
import { check, clean, validate, remove } from './room.js'
import { draw } from './words.js'
import { clue, shareClues } from './clues.js'
import { score, tally } from './scoring.js'

function phase(s, name, seconds, now, wait = []) {
  s.phase = name
  s.stage++
  s.deadline = seconds ? now + seconds * 1000 : 0
  s.wait = wait
}
function start(s, now, localEntry) {
  const ids = s.players.map((p) => p.id)
  check(
    ids.length >= 3 && s.settings.imposters * 2 < ids.length,
    'Need at least three players and an ordinary majority.',
  )
  check(
    s.players.every((p) => p.online && p.ready),
    'Everyone must be online and ready.',
  )
  s.round++
  s.entry = localEntry ?? draw(s.settings.category, s.used)
  s.spies = assign(ids, s.settings.imposters, s.previous)
  s.previous = s.spies
  s.order = shuffle(ids)
  s.clues = []
  s.pass = 0
  s.chat = []
  s.votes = {}
  s.accused = null
  phase(s, 'Role', 30, now, [...ids])
}
// Reserve space for a full pass including JSON escaping. Online snapshots
// also carry chat, players, private cards, results and the wire envelope.
const bytes = (value) => new TextEncoder().encode(JSON.stringify(value)).length
function canExtend(s) {
  const budget = s.localController ? 256 * 1024 : 24 * 1024
  return bytes(s.clues) + 360 * s.order.length <= budget
}
export function restoreRounds(s, now = Date.now()) {
  if (!Object.hasOwn(s.settings, 'passes')) return
  delete s.settings.passes
  if (s.phase === 'Discussion' && s.pass === 1) beginPass(s, now)
  s.rev++
}
function nextPass(s, now) {
  if (s.pass >= 2) {
    check(s.clues.length === s.pass && s.clues.every((pass) => pass.length === s.order.length))
    return phase(s, 'Discussion', s.settings.discussion, now)
  }
  beginPass(s, now)
}
function beginPass(s, now) {
  s.pass++
  s.clues.push([])
  s.remaining = [...s.order]
  nextTurn(s, now)
}
function nextTurn(s, now) {
  const wait = s.settings.system === 'Sequential' ? s.remaining.splice(0, 1) : s.remaining.splice(0)
  phase(s, 'Clues', s.settings.clueTime, now, wait)
}
function submit(s, id, text, now) {
  s.clues.at(-1).push({ id, text })
  s.wait = s.wait.filter((x) => x !== id)
  if (!s.wait.length) s.remaining.length ? nextTurn(s, now) : nextPass(s, now)
}
function finish(s, now, guess) {
  score(s, guess)
  phase(s, 'Results', 0, now)
}
function count(s, now) {
  s.accused = tally(s.votes)
  if (s.settings.final && s.spies.includes(s.accused)) phase(s, 'Final guess', 30, now, [s.accused])
  else finish(s, now)
}
function vote(s, now) {
  check(s.pass >= 2)
  phase(s, 'Voting', s.settings.voting, now, [...s.order])
}
export function tick(s, now = Date.now()) {
  const due = s.deadline && now >= s.deadline
  if (s.phase === 'Clues') {
    const skip = s.wait.filter(
      (id) => due || now - s.players.find((p) => p.id === id).offlineSince >= 30000,
    )
    if (!skip.length) return false
    for (const id of skip) submit(s, id, 'Skipped', now)
  } else if (!due) return false
  else if (s.phase === 'Role') nextPass(s, now)
  else if (s.phase === 'Discussion') vote(s, now)
  else if (s.phase === 'Voting') count(s, now)
  else if (s.phase === 'Final guess') finish(s, now)
  else return false
  s.rev++
  return true
}

export function action(view, type, value) {
  return { id: crypto.randomUUID(), stage: view.stage, rev: view.rev, type, value }
}
// The optional entry is supplied only by the in-process local controller, never by a network action.
export function apply(s, id, a, now = Date.now(), localEntry) {
  tick(s, now)
  const p = s.players.find((p) => p.id === id)
  check(
    p?.online &&
      a &&
      typeof a.type === 'string' &&
      a.type.length <= 16 &&
      typeof a.id === 'string' &&
      /^[a-f0-9-]{36}$/.test(a.id),
  )
  const seen = (s.seen[id] ??= [])
  if (seen.includes(a.id)) return false
  check(
    a.stage === s.stage && Number.isSafeInteger(a.rev) && a.rev >= 0 && a.rev <= s.rev,
    'The game moved on. Try again.',
  )
  const host = id === (s.localController ?? 'host'),
    v = a.value
  switch (s.phase + '/' + a.type) {
    case 'Lobby/settings':
      check(host)
      validate(v, s.players.length)
      s.settings = v
      for (const guest of s.players) guest.ready = guest.id === id
      s.stage++
      break
    case 'Lobby/kick':
      check(host)
      remove(s, v)
      break
    case 'Lobby/ready':
      check(!host && typeof v === 'boolean')
      p.ready = v
      break
    case 'Lobby/start':
      check(host)
      start(s, now, localEntry)
      break
    case 'Role/confirm':
      check(s.wait.includes(id))
      s.wait = s.wait.filter((x) => x !== id)
      if (!s.wait.length) nextPass(s, now)
      break
    case 'Clues/clue':
      submit(s, id, clue(s, id, v), now)
      break
    case 'Discussion/chat':
      s.chat.push({ id, text: clean(v, 200) })
      while (s.chat.length > 40 || bytes(s.chat) > 27 * 1024) s.chat.shift()
      break
    case 'Discussion/another':
      check(host)
      check(canExtend(s), 'The clue board is full. Start voting.')
      beginPass(s, now)
      break
    case 'Discussion/end':
      check(host)
      vote(s, now)
      break
    case 'Voting/vote':
      check(s.wait.includes(id) && s.order.includes(v) && v !== id, 'Choose another player once.')
      s.votes[id] = v
      s.wait = s.wait.filter((x) => x !== id)
      if (!s.wait.length) count(s, now)
      break
    case 'Final guess/guess':
      check(s.accused === id)
      finish(s, now, v === null ? '' : clean(v, 80))
      break
    case 'Results/rematch':
      check(host)
      phase(s, 'Lobby', 0, now)
      for (const guest of s.players) guest.ready = guest.id === id
      break
    default:
      check(false)
  }
  seen.push(a.id)
  if (seen.length > 128) seen.shift()
  s.rev++
  return true
}

// Never spread the authoritative room into a message, including in the lobby.
export function project(s, id) {
  check(s.players.some((p) => p.id === id))
  const { phase, rev, round, stage, settings, deadline } = s
  const view = {
    id,
    phase,
    rev,
    round,
    stage,
    settings,
    deadline,
    players: s.players.map(
      ({ id, name, online, ready, rounds, wins, ordinary, imposter, correct, steals }) => ({
        id,
        name,
        online,
        ready,
        rounds,
        wins,
        ordinary,
        imposter,
        correct,
        steals,
      }),
    ),
  }
  if (phase === 'Lobby') return view
  const spy = s.spies.includes(id)
  view.role = spy ? 'Imposter' : 'Ordinary'
  if (!spy) view.word = s.entry.word
  else if (settings.hint === 'Related word') view.hint = s.entry.hint
  else if (settings.hint === 'Category only') view.hint = s.entry.category
  view.wait = [...s.wait]
  view.order = s.order
  view.pass = s.pass
  if (phase === 'Discussion') view.canExtend = canExtend(s)
  view.clues = shareClues(s)
  view.chat = s.chat
  if (phase === 'Results') {
    view.result = {
      word: s.entry.word,
      hint: s.entry.hint,
      spies: s.spies,
      votes: s.votes,
      accused: s.accused,
      guess: s.guess,
      steal: s.steal,
      spyWin: s.spyWin,
    }
  }
  return structuredClone(view)
}
