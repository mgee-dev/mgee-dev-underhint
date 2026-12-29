import { assign, random, shuffle } from './roles.js'
import { draw } from './words.js'
import { pairs, questions } from './content.js'

const ordinary = (s, id) => {
  if (!s.spies.includes(id)) return { role: 'Ordinary', word: s.entry.word }
  const card = { role: 'Imposter' }
  if (s.settings.hint === 'Related word' && s.settings.difficulty !== 'Blind')
    card.hint = s.entry.hint
  if (s.settings.hint === 'Category only') card.hint = s.entry.category
  return card
}
const neutral = (s, id) => ({
  role: 'Your word',
  word: s.covers.includes(id) ? s.entry.other : s.entry.word,
})
const base = {
  min: 3,
  passes: 2,
  pool: 'bank',
  fixed: { final: false, undercover: 1 },
  card: ordinary,
  target: 'Imposter',
  team: 'Imposters',
  level: 'Easy',
  count: (settings) => settings.imposters,
  role: (s, id) => (s.spies.includes(id) ? 'Imposter' : 'Ordinary'),
  outcome: (s) => !s.spies.includes(s.accused),
}
const hunt = {
  elimination: true,
  level: 'Advanced',
  outcome(s) {
    const left = s.active.filter((id) => s.spies.includes(id)).length
    return !left ? false : left * 2 >= s.active.length ? true : null
  },
}
const paired = { category: 'Random', hint: 'Related word', final: false }
export const modes = {
  Classic: {
    ...base,
    fixed: { undercover: 1 },
    guess: true,
    description: 'One shared word. Imposters blend in with a hint or no word.',
    win: 'Catch an imposter to win. By default a tie saves them. An optional final guess can steal the win.',
  },
  Undercover: {
    ...base,
    pool: 'pairs',
    fixed: { ...paired, undercover: 1 },
    card: neutral,
    target: 'Undercover',
    team: 'Undercover players',
    role: (s, id) => (s.spies.includes(id) ? 'Undercover' : 'Ordinary'),
    description: 'Two related words. Nobody knows which side they’re on.',
    win: 'Identify someone with the minority word. By default a tie or wrong accusation gives Undercover the win.',
  },
  'Odd Question': {
    ...base,
    pool: 'questions',
    passes: 1,
    fixed: { ...paired, undercover: 1, system: 'Simultaneous', mode: 'Typed' },
    card: (s, id) => ({
      role: 'Your question',
      word: s.spies.includes(id) ? s.entry.other : s.entry.word,
    }),
    description: 'Answer privately. Compare everyone’s answers with the majority question.',
    win: 'Catch someone who answered the other question. By default a tie or wrong accusation lets them escape.',
  },
  'Double Deception': {
    ...base,
    ...hunt,
    min: 6,
    pool: 'trios',
    fixed: paired,
    team: 'Opponents',
    target: 'Opponent',
    count: (x) => x.imposters + x.undercover,
    card: (s, id) =>
      s.spies.includes(id) && !s.covers.includes(id)
        ? { role: 'Imposter', hint: s.entry.hint }
        : neutral(s, id),
    role: (s, id) => (s.covers.includes(id) ? 'Undercover' : base.role(s, id)),
    description:
      'Two related words and a third group with only a hint. Opponents don’t know each other.',
    win: 'Eliminate all undercover players and imposters before they equal or outnumber ordinary players.',
  },
  'Last Standing': {
    ...base,
    ...hunt,
    level: 'Intermediate',
    description:
      'Vote one player out at a time. Their role is revealed and the same word stays in play.',
    win: 'Eliminate every imposter before they equal or outnumber the ordinary players.',
  },
  'The Insider': {
    ...base,
    fixed: { ...base.fixed, imposters: 1, hint: 'Related word' },
    target: 'Insider',
    team: 'Insider',
    level: 'Intermediate',
    role: (s, id) => (s.spies.includes(id) ? 'Insider' : 'Group'),
    card: (s, id) =>
      s.spies.includes(id)
        ? { role: 'Insider', word: s.entry.word }
        : { role: 'Group', hint: s.entry.hint },
    description: 'One Insider knows the word. Everyone else gets the same hint.',
    win: 'Find the Insider. By default a tie or a wrong accusation gives the Insider the win.',
  },
}
export const rules = (s) => modes[s.settings.variant]
export const minimum = (x) => Math.max(modes[x.variant].min, 2 * modes[x.variant].count(x) + 1)
// Preserve the configured split as far as a smaller active roster allows.
export function fitRoles(settings, n) {
  const m = modes[settings.variant]
  const limit = Math.floor((Math.max(n, m.min) - 1) / 2)
  const double = m.pool === 'trios'
  const imposters = Math.min(settings.imposters, limit - Number(double))
  const undercover = double ? Math.min(settings.undercover, limit - imposters) : settings.undercover
  return { ...settings, imposters, undercover }
}
export function deal(s, ids, entry) {
  const m = rules(s)
  s.entry =
    entry ??
    (m.pool === 'bank'
      ? draw(s.settings.category, s.used, s.settings.difficulty)
      : pick(m.pool, s.used))
  s.spies = assign(ids, m.count(s.settings), s.previous, s.settings.assignment, s.party.records)
  s.covers =
    m.pool === 'pairs'
      ? [...s.spies]
      : m.pool === 'trios'
        ? shuffle(s.spies).slice(0, s.settings.undercover)
        : []
  s.previous = s.spies
  s.order = shuffle(ids)
  s.active = [...s.order]
  s.out = []
  s.runoff = false
  s.candidates = []
  s.correct = []
}
function pick(pool, used) {
  const questionsOnly = pool === 'questions'
  const list = questionsOnly ? questions : pairs
  const ids = list.map((_, i) => (questionsOnly ? 'q:' : 'p:') + i)
  let available = ids.filter((id) => !used.includes(id))
  if (!available.length) {
    const last = used.at(-1)
    used.splice(0, used.length, ...used.filter((id) => !ids.includes(id)))
    available = ids.filter((id) => id !== last)
  }
  const id = available[random(available.length)]
  used.push(id)
  const [a, b, hint] = list[ids.indexOf(id)]
  const [word, other] = random(2) ? [a, b] : [b, a]
  return { id, word, other, hint: pool === 'trios' ? hint : undefined }
}
