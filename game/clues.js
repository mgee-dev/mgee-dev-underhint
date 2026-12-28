import { check, clean } from './room.js'
import { customKey, matches, normalize } from './words.js'
export function clue(s, id, value) {
  check(s.wait.includes(id), 'It is not your turn.')
  if (value === null) return 'Skipped'
  if (value === true) {
    check(s.settings.mode !== 'Typed' && s.settings.system === 'Sequential')
    return 'Spoken aloud'
  }
  check(s.settings.mode !== 'Spoken')
  const text = clean(value, 48)
  const custom = s.entry.category === 'Custom'
  const key = custom ? customKey(text) : normalize(text)
  check(key, 'Use a letter or number.')
  // Only warn players who already know the answer. An imposter could use
  // a secret-dependent validation response to test guesses before the vote.
  if (!s.spies.includes(id)) {
    const reveals = custom ? key.includes(s.entry.id) : matches(s.entry, text)
    check(!reveals, 'That is the secret word. Try another clue.')
  }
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
