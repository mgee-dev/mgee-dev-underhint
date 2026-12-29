import { vocabulary } from './data.js'
import { associations } from './hints.js'
export const normalize = (text) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]/g, '')
// Custom answers need a Unicode comparison key. Keep the bank's existing
// IDs and alias matching unchanged, including for online rooms.
export const customKey = (text) =>
  text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')

export const words = vocabulary.flatMap(([category, level, group, items]) =>
  items.map((item) => {
    const [word, aliases = [], legacy = []] = typeof item === 'string' ? [item] : item
    const tiers = associations(group, word, legacy)
    return {
      id: normalize(word),
      category,
      level,
      group,
      word,
      aliases,
      hints: tiers.Standard,
      tiers,
    }
  }),
)
export const categories = [...new Set(words.map((w) => w.category))].sort()
export function matches(entry, value) {
  if (entry.category === 'Custom') return entry.id === customKey(value)
  return [entry.word, ...entry.aliases].some((w) => normalize(w) === normalize(value))
}
