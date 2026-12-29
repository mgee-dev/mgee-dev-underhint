import { banks } from './content.js'
import { categories } from './words.js'

export const packs = {
  All: categories,
  'General Knowledge': [
    'General knowledge',
    'Animals',
    'Science',
    'Geography',
    'Countries',
    'School',
    'Nature',
    'Professions',
  ],
  'Everyday Life': [
    'Places',
    'Everyday objects',
    'School',
    'Food',
    'Drinks',
    'Fast food',
    'Transport',
    'Clothing',
    'Professions',
    'Hobbies',
  ],
  'Science and Technology': [
    'Science',
    'Nature',
    'Weather',
    'Environments',
    'Technology',
    'Human body',
    'Animals',
  ],
  Geography: ['Geography', 'Cities', 'Countries', 'Environments'],
  Entertainment: [
    'Entertainment',
    'Films',
    'Music',
    'Celebrities',
    'Video games',
    'Television',
    'Fiction and fantasy',
    'Hobbies',
  ],
  Sports: ['Sports'],
  'Challenging Concepts': categories,
}
export const filterDefaults = { pack: 'All', prompt: 'Mixed', excluded: [] }
export const prompts = ['Mixed', 'Easy', 'Medium', 'Hard']
export const minimumPool = 5
// A small cache shared by setup, validation and deals. No player state or history.
const cache = new Map()
export function eligible(mode, s) {
  const insider = mode.team === 'Insider'
  const { pack, prompt, category, excluded } = s
  const key = JSON.stringify([mode.pool, insider, pack, prompt, category, excluded])
  if (cache.has(key)) return cache.get(key)
  const allowed = packs[pack]
  if (!Array.isArray(allowed)) return []
  let pool = banks[mode.pool].filter(
    (e) =>
      (category === 'Random' || category === e.category) &&
      allowed.includes(e.category) &&
      !excluded.includes(e.category) &&
      (pack !== 'Challenging Concepts' || e.level === 'Hard') &&
      (prompt === 'Mixed' || e.level === prompt),
  )
  if (insider) {
    // Even after filtering, the shared clue must still fit at least three answers.
    const counts = new Map()
    for (const e of pool) counts.set(e.group, (counts.get(e.group) ?? 0) + 1)
    pool = pool.filter((e) => counts.get(e.group) >= 3)
  }
  if (cache.size >= 64) cache.delete(cache.keys().next().value)
  cache.set(key, pool)
  return pool
}
export const available = (mode, s) => eligible(mode, s).length >= minimumPool

// Used for trusted setup transitions only. Untrusted packets are rejected as-is.
export function fitContent(mode, s, custom) {
  if (custom) return { ...s, ...filterDefaults, category: 'Random' }
  const next = { ...s }
  if (next.category !== 'Random') next.excluded = []
  if (!available(mode, next)) next.prompt = 'Mixed'
  if (!available(mode, next)) next.category = 'Random'
  if (!available(mode, next)) next.excluded = []
  if (!available(mode, next)) next.pack = 'All'
  return next
}
