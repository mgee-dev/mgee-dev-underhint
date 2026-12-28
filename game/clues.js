import { check, clean } from './room.js'
import { matches, normalize } from './words.js'
export function clue(s, id, value) {
  check(s.wait.includes(id), 'It is not your turn.')
  if (value === null) return 'Skipped'
  if (value === true) {
    check(s.settings.mode !== 'Typed' && s.settings.system === 'Sequential')
    return 'Spoken aloud'
  }
  check(s.settings.mode !== 'Spoken')
  const text = clean(value, 48)
  check(normalize(text), 'Use a letter or number.')
  if (!s.spies.includes(id))
    check(!matches(s.entry, text), 'That is the secret word. Try another clue.')
  return text
}
export function shareClues(s) {
  return s.clues.map((pass, index) =>
    pass.map((c) => {
      if (s.phase === 'Clues' && s.settings.system === 'Simultaneous' && index === s.pass - 1)
        return { id: c.id }
      return c
    }),
  )
}
