import { source } from './data.js'
import { random } from './roles.js'
export const normalize = (text) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]/g, '')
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
export const matches = (entry, value) =>
  [entry.word, ...entry.aliases].some((w) => normalize(w) === normalize(value))
export function draw(category, used) {
  const pool = words.filter((w) => category === 'Random' || w.category === category)
  let fresh = pool.filter((w) => !used.includes(w.id))
  if (!fresh.length) {
    const ids = new Set(pool.map((w) => w.id))
    const last = used.at(-1)
    used.splice(0, used.length, ...used.filter((id) => !ids.has(id)))
    fresh = pool.filter((w) => w.id !== last)
  }
  const entry = fresh[random(fresh.length)]
  used.push(entry.id)
  return { ...entry, hint: entry.hints[random(entry.hints.length)] }
}
