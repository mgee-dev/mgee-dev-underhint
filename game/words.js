import { taggedHint } from './hints.js'
import { source } from './data.js'
import { random } from './roles.js'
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
export const categories = Object.keys(source)
export const words = categories.flatMap((category) =>
  source[category]
    .trim()
    .split(/\s*[|\n]\s*/)
    .map((entry) => {
      const [names, clues] = entry.split(':')
      const [word, ...aliases] = names.split('/')
      return { id: normalize(word), category, word, aliases, hints: clues.split(',') }
    }),
)
export function matches(entry, value) {
  if (entry.category === 'Custom') return entry.id === customKey(value)
  return [entry.word, ...entry.aliases].some((w) => normalize(w) === normalize(value))
}
export function draw(category, used, difficulty = 'Standard') {
  const tiered = ['Easy', 'Hard'].includes(difficulty)
  const pool = words.filter(
    (w) =>
      (category === 'Random' || w.category === category) && (!tiered || taggedHint(w, difficulty)),
  )
  let fresh = pool.filter((w) => !used.includes(w.id))
  if (!fresh.length) {
    const ids = new Set(pool.map((w) => w.id))
    const last = used.at(-1)
    used.splice(0, used.length, ...used.filter((id) => !ids.has(id)))
    fresh = pool.filter((w) => w.id !== last)
  }
  const entry = fresh[random(fresh.length)]
  used.push(entry.id)
  return {
    ...entry,
    hint:
      difficulty === 'Blind'
        ? undefined
        : tiered
          ? taggedHint(entry, difficulty)
          : entry.hints[random(entry.hints.length)],
  }
}
