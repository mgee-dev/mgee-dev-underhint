import { filterDefaults } from './filters.js'
import { compatible } from './gameplay.js'
import { modes, fitRoles } from './modes.js'
import { defaults, validate, check } from './room.js'
import { random } from './roles.js'
import { switchScores } from './scoring.js'
import { finished } from './standings.js'

export function setLength(s, n) {
  check(
    !s.round && Number.isSafeInteger(n) && n >= 0 && n <= 999,
    'Choose casual or 1–999 matches before the first match.',
  )
  s.party.length = n
}
export const eligible = (n) => Object.keys(modes).filter((k) => modes[k].min <= n && n <= 12)
export const headcount = (s) => s.players.length - Number(s.party.source === 'Custom')
export const available = (s) => eligible(headcount(s) - s.players.filter((p) => !p.online).length)
export function resetReady(s) {
  for (const p of s.players) p.ready = p.id === (s.localController ?? 'host')
  s.stage++
}
export function configure(s, settings) {
  check(!finished(s.party), 'Tournament complete.')
  validate(settings, headcount(s), !!s.localController, s.party.source === 'Custom')
  const last = s.settings.variant
  if (s.round && last !== settings.variant)
    check(eligible(headcount(s)).includes(settings.variant), 'Not enough players for this game.')
  s.party.preferences[last] = s.settings
  if (last !== settings.variant) {
    switchScores(s, settings.variant)
    delete s.previous
  }
  s.settings = { ...settings }
  resetReady(s)
}

// Restore the last settings for this mode, then constrain them to today's roster.
export function fitted(s, variant, n = headcount(s)) {
  const m = modes[variant]
  const prefs = s.party.preferences[variant]
  const settings = {
    ...defaults,
    ...(s.settings.variant === variant ? s.settings : (prefs ?? s.settings)),
    variant,
    ...m.fixed,
  }
  const count = Math.max(m.min, n)
  settings.capacity = s.localController ? count : Math.max(s.settings.capacity, count)
  if (s.localController) {
    settings.clueTime = settings.discussion = 0
    if (s.party.source === 'Custom')
      Object.assign(settings, { ...filterDefaults, category: 'Random', hint: 'Related word' })
  }
  return compatible(fitRoles(settings, count), !!s.localController, s.party.source === 'Custom')
}
function choose(s, variant) {
  configure(s, fitted(s, variant))
  delete s.poll
  s.phase = 'Lobby'
  s.deadline = 0
}
export function selectMode(s, choice, now) {
  check(!finished(s.party))
  const { method, variant, avoid } = choice ?? {}
  const choices = available(s)
  check(choices.length, 'Choose 3–12 active players first.')
  if (method === 'Manual') {
    check(choices.includes(variant), 'Not enough active players for this mode.')
    choose(s, variant)
  } else if (method === 'Random') {
    check(typeof avoid === 'boolean')
    const pool = choices.filter((k) => !avoid || k !== s.party.last)
    choose(s, pool[random(pool.length)])
    s.party.avoid = avoid
  } else {
    check(method === 'Democratic')
    const master = s.party.source === 'Custom' ? s.party.rotation.queue[0] : null
    const voters = s.players.filter((p) => p.online && p.id !== master).map((p) => p.id)
    check(voters.length >= 3, 'At least three active players must be connected.')
    s.poll = { choices, voters, ballots: {} }
    s.phase = 'Mode vote'
    s.deadline = s.localController ? 0 : now + 45000
    resetReady(s)
  }
  s.party.method = method
}
export const pendingVoters = (poll) => poll.voters.filter((id) => !Object.hasOwn(poll.ballots, id))
export function modeVote(s, id, variant) {
  check(
    pendingVoters(s.poll).includes(id) && s.poll.choices.includes(variant),
    'Choose one available game once.',
  )
  s.poll.ballots[id] = variant
  if (!pendingVoters(s.poll).length) resolvePoll(s)
}
export function resolvePoll(s) {
  const { choices, ballots } = s.poll
  const counts = choices.map((k) => Object.values(ballots).filter((x) => x === k).length)
  const top = Math.max(...counts)
  const tied = choices.filter((_, i) => counts[i] === top)
  choose(s, tied[random(tied.length)])
}
export function pollView(s, id) {
  const { choices, ballots, voters } = s.poll
  return {
    choices,
    cast: Object.keys(ballots).length,
    total: voters.length,
    canVote: pendingVoters(s.poll).includes(id),
  }
}

// Retain the room, party ledger, replay protection and draw history only.
export function clearMatch(s) {
  for (const key of [
    'entry',
    'spies',
    'covers',
    'order',
    'active',
    'out',
    'runoff',
    'candidates',
    'correct',
    'clues',
    'pass',
    'chat',
    'votes',
    'accused',
    'remaining',
    'guess',
    'steal',
    'spyWin',
    'voters',
    'drawn',
    'wait',
    'master',
    'previous',
    'turns',
    'decisions',
    'retryPass',
  ])
    delete s[key]
  s.phase = 'Lobby'
  s.deadline = 0
  resetReady(s)
}
