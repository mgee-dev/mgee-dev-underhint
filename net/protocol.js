import { modes } from '../game/modes.js'
import { check } from '../game/room.js'
export const recovery = 600000,
  lifetime = 4 * 3600000
export function rate(peer, now) {
  peer.recent = (peer.recent || []).filter((t) => now - t < 5000)
  check(peer.recent.length < 10, 'Too many actions. Wait a moment.')
  peer.recent.push(now)
}
export function validView(view, last, id) {
  return (
    view?.id === id &&
    Object.hasOwn(modes, view.settings?.variant) &&
    Number.isSafeInteger(view.rev) &&
    view.rev >= (last?.rev ?? 0) &&
    Array.isArray(view.players) &&
    view.players.length <= 12 &&
    view.players.some((p) => p.id === id) &&
    ['Lobby', 'Role', 'Clues', 'Discussion', 'Voting', 'Final guess', 'Results'].includes(
      view.phase,
    )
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
