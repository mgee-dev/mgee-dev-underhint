import { modes, minimum } from './modes.js'
import { categories } from './words.js'
export const defaults = {
  variant: 'Classic',
  undercover: 1,
  capacity: 8,
  imposters: 1,
  category: 'Random',
  hint: 'Related word',
  mode: 'Mixed',
  system: 'Sequential',
  clueTime: 30,
  discussion: 90,
  voting: 45,
  final: true,
}
const numbers = (n) => Array.from({ length: n }, (_, i) => i + 1)
export const options = {
  variant: Object.keys(modes),
  undercover: numbers(4),
  capacity: numbers(12).slice(2),
  imposters: numbers(5),
  category: ['Random', ...categories],
  hint: ['Related word', 'Category only', 'No hint'],
  mode: ['Mixed', 'Typed', 'Spoken'],
  system: ['Sequential', 'Simultaneous'],
  clueTime: [15, 30, 60, 0],
  discussion: [30, 60, 90, 120, 180, 0],
  voting: [15, 30, 45, 60, 90, 120],
  final: [true, false],
}
export function check(condition, message = 'Action unavailable.') {
  if (!condition) throw Error(message)
}
export function clean(value, max) {
  check(
    typeof value === 'string' &&
      value.length <= max &&
      value.trim() &&
      !/[\p{Cc}\p{Cf}]/u.test(value),
    'Enter valid text up to ' + max + ' characters.',
  )
  return value.trim()
}
export function validate(settings, n) {
  check(
    settings &&
      Object.keys(settings).length === Object.keys(options).length &&
      Object.entries(options).every(([key, values]) => values.includes(settings[key])),
    'Check the room settings.',
  )
  check(settings.capacity >= n, 'The room already has more players.')
  check(
    Object.entries(modes[settings.variant].fixed).every(([key, value]) => settings[key] === value),
    'Incompatible mode settings.',
  )
  check(settings.capacity >= minimum(settings), 'Need more players for this role balance.')
  check(
    !(settings.system === 'Simultaneous' && settings.mode === 'Spoken'),
    'Spoken clues require sequential turns.',
  )
}
export function player(id, name) {
  return {
    id,
    name: clean(name, 18),
    ready: id === 'host',
    online: true,
    rounds: 0,
    wins: 0,
    ordinary: 0,
    imposter: 0,
    correct: 0,
    steals: 0,
  }
}
export function add(s, id, name) {
  check(s.phase === 'Lobby', 'A round is in progress.')
  check(s.players.length < s.settings.capacity, 'Room full.')
  const seat = player(id, name)
  check(
    !s.players.some((p) => p.id === id || p.name.toLowerCase() === seat.name.toLowerCase()),
    'Nickname already taken.',
  )
  s.players.push(seat)
  s.rev++
}
export function emptyRoom(settings) {
  validate(settings, 1)
  return {
    settings,
    players: [],
    phase: 'Lobby',
    round: 0,
    rev: 0,
    stage: 0,
    used: [],
    previous: [],
    seen: {},
  }
}
export function room(name, settings = defaults) {
  const s = emptyRoom(settings)
  add(s, 'host', name)
  return s
}
export function remove(s, id) {
  check(id !== 'host' && s.players.some((p) => p.id === id))
  s.players = s.players.filter((p) => p.id !== id)
  delete s.seen[id]
  s.rev++
}
