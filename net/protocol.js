import { modes } from '../game/modes.js'
import { maxMembers } from '../game/standings.js'
import { check, validate } from '../game/room.js'
export const recovery = 600000,
  lifetime = 4 * 3600000
export function rate(peer, now) {
  peer.recent = (peer.recent || []).filter((t) => now - t < 5000)
  check(peer.recent.length < 10, 'Too many actions. Wait a moment.')
  peer.recent.push(now)
}
function validParty({ party, phase, poll, round }) {
  if (
    !Number.isSafeInteger(party?.completed) ||
    party.completed < 0 ||
    party.completed > round ||
    !Number.isInteger(party.length) ||
    party.length < 0 ||
    party.length > 999
  )
    return false
  if (phase === 'Mode vote')
    return (
      Array.isArray(poll?.choices) &&
      poll.choices.length <= 6 &&
      poll.choices.every((k) => Object.hasOwn(modes, k)) &&
      typeof poll.canVote === 'boolean' &&
      Number.isInteger(poll.cast) &&
      Number.isInteger(poll.total) &&
      poll.cast >= 0 &&
      poll.cast <= poll.total &&
      poll.total <= 12
    )
  if (['Lobby', 'Summary', 'Results'].includes(phase)) {
    if (!Array.isArray(party.standings) || party.standings.length > maxMembers) return false
    if (phase !== 'Results' && (!Array.isArray(party.records) || party.records.length > 10))
      return false
  }
  return true
}
export function validView(view, last, id) {
  try {
    validate(view?.settings, view?.players?.length)
  } catch {
    return false
  }
  return (
    view?.id === id &&
    Object.hasOwn(modes, view.settings?.variant) &&
    validParty(view) &&
    Number.isSafeInteger(view.rev) &&
    view.rev >= (last?.rev ?? 0) &&
    Array.isArray(view.players) &&
    view.players.length <= 12 &&
    view.players.some((p) => p.id === id) &&
    [
      'Lobby',
      'Summary',
      'Mode vote',
      'Role',
      'Clues',
      'Discussion',
      'Voting',
      'Final guess',
      'Results',
    ].includes(view.phase)
  )
}
export function presence(s, id, online, now) {
  const p = s.players.find((p) => p.id === id)
  if (!p || p.online === online) return false
  p.online = online
  if (online) delete p.offlineSince
  else {
    p.offlineSince = now
    p.ready = false
  }
  s.rev++
  return true
}
