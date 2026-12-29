import { filterDefaults, prompts, packs, available } from './filters.js'
import { gameplayDefaults, gameplayOptions, compatible } from './gameplay.js'
import { archive, newParty, maxMembers, finished } from './standings.js'
import { modes, minimum, fitRoles } from './modes.js'
import { categories } from './words.js'
export const defaults = {
  ...gameplayDefaults,
  ...filterDefaults,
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
  ...gameplayOptions,
  pack: Object.keys(packs),
  prompt: prompts,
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
export function validate(settings, n, local = false, custom = false) {
  check(
    settings &&
      Object.keys(settings).length === Object.keys(options).length + 1 &&
      Array.isArray(settings.excluded) &&
      settings.excluded.length <= categories.length &&
      new Set(settings.excluded).size === settings.excluded.length &&
      settings.excluded.every((c) => categories.includes(c)) &&
      (settings.category === 'Random' || !settings.excluded.length) &&
      Object.entries(options).every(([key, values]) => values.includes(settings[key])),
    'Check the room settings.',
  )
  check(settings.capacity >= n, 'The room already has more players.')
  check(
    Object.entries(modes[settings.variant].fixed).every(([key, value]) => settings[key] === value),
    'Incompatible mode settings.',
  )
  check(
    custom
      ? settings.category === 'Random' &&
          settings.pack === 'All' &&
          settings.prompt === 'Mixed' &&
          !settings.excluded.length
      : available(modes[settings.variant], settings),
    'Choose a broader content filter.',
  )
  const safe = compatible(settings, local, custom)
  check(
    Object.keys(gameplayOptions).every((k) => safe[k] === settings[k]),
    'Incompatible gameplay options.',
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
    masters: 0,
  }
}
export function add(s, id, name) {
  check(s.phase === 'Lobby', 'A round is in progress.')
  check(!finished(s.party), 'Tournament complete.')
  check(s.players.length < s.settings.capacity, 'Room full.')
  check(s.players.length + s.party.departed.length < maxMembers, 'Party roster limit reached.')
  const seat = player(id, name)
  check(
    !s.players.some((p) => p.id === id || p.name.toLowerCase() === seat.name.toLowerCase()),
    'Nickname already taken.',
  )
  s.players.push(seat)
  s.rev++
}
export function emptyRoom(settings, local = false, custom = false) {
  validate(settings, 1, local, custom)
  return {
    party: newParty(),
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
  check(s.phase === 'Lobby' && !finished(s.party))
  archive(
    s,
    s.players.find((p) => p.id === id),
  )
  s.players = s.players.filter((p) => p.id !== id)
  if (s.round && minimum(s.settings) > s.players.length) {
    s.settings = fitRoles(s.settings, s.players.length)
    for (const p of s.players) p.ready = p.id === 'host'
    s.stage++
  }
  delete s.seen[id]
  s.rev++
}
