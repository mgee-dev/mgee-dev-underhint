import { modes } from './modes.js'
import { fitContent } from './filters.js'

export const gameplayOptions = {
  control: ['Host', 'Democratic', 'Automatic'],
  decisionTime: [15, 30, 45, 60, 90, 120],
  autoRounds: [2, 3, 4, 5],
  assignment: ['Balanced', 'Pure Random', 'Adaptive'],
  order: ['Fixed', 'Randomised', 'Rotating'],
  difficulty: ['Standard', 'Easy', 'Hard', 'Blind'],
  anonymous: [false, true],
  tie: ['Mode default', 'Runoff', 'Random draw', 'Another pass'],
  quick: [false, true],
}
export const gameplayDefaults = Object.fromEntries(
  Object.entries(gameplayOptions).map(([k, v]) => [k, v[0]]),
)
gameplayDefaults.decisionTime = 45

export function capabilities(s, local = false, custom = false) {
  const m = modes[s.variant]
  const odd = m.pool === 'questions'
  const related = !custom && m.pool === 'bank' && s.hint === 'Related word'
  return {
    odd,
    related,
    tiers: related,
    blind: related && m.team !== 'Insider',
    anonymous: s.system === 'Simultaneous' && s.mode === 'Typed',
    quick: local && !odd && s.system === 'Sequential' && s.mode === 'Spoken',
  }
}
// Apply only when composing a new setup. Incoming host commands must already
// be valid, so the engine can reject inconsistent packets instead of fixing them.
export function compatible(s, local = false, custom = false) {
  const c = capabilities(s, local, custom)
  const out = fitContent(modes[s.variant], s, custom)
  if (c.odd) {
    out.control = 'Host'
    if (s.tie === 'Another pass') out.tie = 'Mode default'
  }
  if (!c.quick) out.quick = false
  if (!c.anonymous) out.anonymous = false
  if (s.difficulty === 'Blind' ? !c.blind : !c.tiers) out.difficulty = 'Standard'
  return out
}
export function preset(name, s, local, custom) {
  const rules = {
    'Classic Party': {},
    'Quick Play': {
      control: 'Automatic',
      clueTime: 15,
      discussion: 30,
      voting: 30,
      ...(local ? { mode: 'Spoken', quick: true } : {}),
    },
    Strategic: { control: 'Democratic', order: 'Randomised', tie: 'Runoff' },
    Competitive: {
      mode: 'Typed',
      system: 'Simultaneous',
      assignment: 'Adaptive',
      tie: 'Runoff',
      discussion: 60,
    },
  }
  return compatible(
    {
      ...s,
      ...gameplayDefaults,
      system: 'Sequential',
      mode: 'Mixed',
      clueTime: 30,
      discussion: 90,
      voting: 45,
      ...rules[name],
      ...modes[s.variant].fixed,
    },
    local,
    custom,
  )
}
