import {
  configure,
  selectMode,
  modeVote,
  resolvePoll,
  pollView,
  clearMatch,
  setLength,
  resetReady,
} from './party.js'
import { partyView, recordMatch, finished } from './standings.js'
import { random, shuffle, nextOrder } from './roles.js'
import { check, clean, validate, remove } from './room.js'
import { rules, minimum, deal } from './modes.js'
import { clue, shareClues } from './clues.js'
import { score, leaders } from './scoring.js'

function phase(s, name, seconds, now, wait = []) {
  s.phase = name
  s.stage++
  s.deadline = seconds ? now + seconds * 1000 : 0
  s.wait = wait
}
function start(s, now, localEntry) {
  check(!finished(s.party), 'Tournament complete.')
  validate(s.settings, s.players.length, !!s.localController, !!s.master)
  const ids = s.players.map((p) => p.id)
  check(
    ids.length >= minimum(s.settings),
    'Need ' + minimum(s.settings) + ' active players and an ordinary majority.',
  )
  check(
    s.players.every((p) => p.online && p.ready),
    'Everyone must be online and ready.',
  )
  const previous = s.party.records[0]
  if (previous?.variant === s.settings.variant) {
    s.previous = previous.players
      .filter((p) => !['Ordinary', 'Group'].includes(p.role))
      .map((p) => p.id)
  }
  s.round++
  deal(s, ids, localEntry)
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
  if (rules(s).pool === 'questions') return false
  const budget = s.localController ? 256 * 1024 : 32 * 1024
  const n = s.active.length
  // Save a full compulsory pass for each possible subsequent elimination.
  const reserve = rules(s).elimination ? (n * (n - 1)) / 2 - 3 : 0
  return bytes(s.clues) + 360 * (n + reserve) <= budget
}
export function restoreRounds(s, now = Date.now()) {
  if (!Object.hasOwn(s.settings, 'passes')) return
  delete s.settings.passes
  if (s.phase === 'Discussion' && s.pass === 1) beginPass(s, now)
  s.rev++
}
function nextPass(s, now) {
  if (s.pass >= rules(s).passes) {
    check(s.clues.length === s.pass && s.clues.at(-1).length === s.active.length)
    if (s.retryPass) return vote(s, now)
    if (s.settings.control === 'Automatic') {
      if (s.pass < s.settings.autoRounds && canExtend(s)) return beginPass(s, now)
      return vote(s, now)
    }
    if (s.settings.control === 'Democratic') {
      if (!canExtend(s)) return vote(s, now)
      s.decisions = {}
      return phase(s, 'Discussion', s.localController ? 0 : s.settings.decisionTime, now, [
        ...s.active,
      ])
    }
    const timer =
      s.settings.discussion || (!s.localController && !s.active.includes('host') ? 60 : 0)
    return phase(s, 'Discussion', timer, now)
  }
  beginPass(s, now)
}
function resolveDecisions(s, now) {
  const choices = Object.values(s.decisions)
  delete s.decisions
  if (choices.filter((x) => x === 'another').length * 2 > choices.length && canExtend(s))
    beginPass(s, now)
  else vote(s, now)
}
function beginPass(s, now) {
  s.pass++
  s.clues.push([])
  s.turns = nextOrder(s.active, s.turns, s.settings.order)
  s.remaining = [...s.turns]
  nextTurn(s, now)
}
function nextTurn(s, now) {
  const wait = s.settings.system === 'Sequential' ? s.remaining.splice(0, 1) : s.remaining.splice(0)
  phase(s, 'Clues', s.settings.clueTime, now, wait)
}
function submit(s, id, text, now) {
  s.clues.at(-1).push({ id, text })
  s.wait = s.wait.filter((x) => x !== id)
  if (s.wait.length) return
  if (s.remaining.length) return nextTurn(s, now)
  // Shuffle once, independent of both turn order and arrival order. Discard
  // author IDs permanently before exposing this pass to any participant.
  if (s.settings.anonymous)
    s.clues[s.pass - 1] = shuffle(s.clues.at(-1).map(({ text }) => ({ text })))
  nextPass(s, now)
}
function finish(s, now, guess) {
  check(s.party.completed === s.round - 1)
  score(s, guess)
  recordMatch(s)
  phase(s, 'Results', 0, now)
}
function count(s, now) {
  const m = rules(s)
  let top = leaders(s.votes)
  const policy =
    s.settings.tie === 'Mode default' ? (m.elimination ? 'Runoff' : 'Escape') : s.settings.tie
  if (top.length !== 1 && policy !== 'Escape') {
    if (policy === 'Another pass' && !s.retryPass && canExtend(s)) {
      s.votes = {}
      s.candidates = []
      s.retryPass = true
      return beginPass(s, now)
    }
    if (policy === 'Runoff' && !s.runoff) return vote(s, now, top.length ? top : s.active)
    if (!top.length) top = s.candidates
    top = [top[random(top.length)]]
    s.drawn = true
  }
  delete s.retryPass
  s.accused = top.length === 1 ? top[0] : null
  for (const [id, target] of Object.entries(s.votes))
    if (s.spies.includes(target) && !s.correct.includes(id)) s.correct.push(id)
  if (m.elimination) {
    s.active = s.active.filter((id) => id !== s.accused)
    const out = { id: s.accused, drawn: s.drawn }
    if (m.pool === 'bank') out.role = m.role(s, s.accused)
    s.out.push(out)
    if (m.outcome(s) === null) {
      s.votes = {}
      s.accused = null
      s.runoff = false
      s.candidates = []
      return beginPass(s, now)
    }
  }
  if (m.guess && s.settings.final && s.spies.includes(s.accused))
    phase(s, 'Final guess', 30, now, [s.accused])
  else finish(s, now)
}
function vote(s, now, runoff = null) {
  check(s.pass >= rules(s).passes)
  s.runoff = !!runoff
  s.candidates = runoff ?? s.active
  s.votes = {}
  s.voters = [...s.active]
  s.drawn = false
  phase(s, 'Voting', s.settings.voting, now, [...s.active])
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
  else if (s.phase === 'Mode vote') resolvePoll(s)
  else if (s.phase === 'Role') nextPass(s, now)
  else if (s.phase === 'Discussion') s.decisions ? resolveDecisions(s, now) : vote(s, now)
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
    case 'Lobby/settings': {
      check(host)
      const changed = v?.variant !== s.settings.variant
      configure(s, v)
      if (changed) s.party.method = 'Manual'
      break
    }
    case 'Lobby/format':
      check(host)
      setLength(s, v)
      resetReady(s)
      break
    case 'Lobby/selectMode':
      check(host)
      selectMode(s, v, now)
      break
    case 'Mode vote/modeVote':
      modeVote(s, id, v)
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
      check(s.active.includes(id))
      s.chat.push({ id, text: clean(v, 200) })
      while (s.chat.length > 40 || bytes(s.chat) > 18 * 1024) s.chat.shift()
      break
    case 'Discussion/decision':
      check(
        s.decisions && s.wait.includes(id) && (v === 'another' || v === 'vote'),
        'Choose once during discussion.',
      )
      s.decisions[id] = v
      s.wait = s.wait.filter((x) => x !== id)
      if (!s.wait.length) resolveDecisions(s, now)
      break
    case 'Discussion/another':
      check(s.settings.control === 'Host' && host && (s.localController || s.active.includes(id)))
      check(canExtend(s), 'The clue board is full. Start voting.')
      beginPass(s, now)
      break
    case 'Discussion/end':
      check(s.settings.control === 'Host' && host && (s.localController || s.active.includes(id)))
      vote(s, now)
      break
    case 'Voting/vote':
      check(
        s.wait.includes(id) && s.candidates.includes(v) && v !== id,
        'Choose another player once.',
      )
      s.votes[id] = v
      s.wait = s.wait.filter((x) => x !== id)
      if (!s.wait.length) count(s, now)
      break
    case 'Final guess/guess':
      check(s.accused === id)
      finish(s, now, v === null ? '' : clean(v, 80))
      break
    case 'Results/recap':
      check(host && finished(s.party))
      clearMatch(s)
      s.phase = 'Summary'
      break
    case 'Results/rematch':
      check(host)
      check(!finished(s.party), 'Tournament complete.')
      clearMatch(s)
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
    party: partyView(s),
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
  if (phase === 'Mode vote') view.poll = pollView(s, id)
  if (phase === 'Lobby' || phase === 'Mode vote' || phase === 'Summary')
    return structuredClone(view)
  const m = rules(s)
  view.active = s.active
  view.out = s.out
  if (s.active.includes(id)) Object.assign(view, m.card(s, id))
  if (phase === 'Voting') {
    view.candidates = s.candidates
    view.runoff = s.runoff
  }
  if (m.pool === 'questions' && !['Role', 'Clues'].includes(phase)) view.majority = s.entry.word
  const privateWait = !!s.decisions || (phase === 'Clues' && settings.anonymous)
  view.wait = privateWait ? s.wait.filter((x) => x === id) : [...s.wait]
  if (s.decisions) view.decided = s.active.length - s.wait.length
  if (phase === 'Clues' && !settings.anonymous) view.turns = s.turns
  if (s.retryPass) view.retryPass = true
  view.order = s.order
  view.pass = s.pass
  if (phase === 'Discussion') view.canExtend = canExtend(s)
  view.clues = shareClues(s)
  if (phase !== 'Results') view.chat = s.chat
  if (phase === 'Results') {
    view.result = {
      roles: Object.fromEntries(s.order.map((id) => [id, m.role(s, id)])),
      other: s.entry.other,
      word: s.entry.word,
      hint: s.entry.hint,
      spies: s.spies,
      votes: s.votes,
      voters: s.voters,
      accused: s.accused,
      drawn: !!s.drawn,
      guess: s.guess,
      steal: s.steal,
      spyWin: s.spyWin,
    }
  }
  return structuredClone(view)
}
