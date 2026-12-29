import { rules } from './modes.js'
import { check, clean } from './room.js'
import { customKey, matches, normalize } from './words.js'
export function clue(s, id, value) {
  check(s.wait.includes(id), 'It is not your turn.')
  const m = rules(s)
  if (m.pool === 'questions') {
    const answer = clean(value, 80)
    check(
      customKey(answer) && !customKey(answer).includes(customKey(m.card(s, id).word)),
      'Give an answer without repeating your question.',
    )
    return answer
  }
  if (value === null) return 'Skipped'
  if (value === true) {
    check(s.settings.mode !== 'Typed' && s.settings.system === 'Sequential')
    return 'Spoken aloud'
  }
  check(s.settings.mode !== 'Spoken')
  const text = clean(value, 48)
  if (m.pool !== 'bank') {
    const own = m.card(s, id).word
    check(
      customKey(text) && (!own || !customKey(text).includes(customKey(own))),
      'Give a clue without including your word.',
    )
    return text
  }
  const custom = s.entry.category === 'Custom'
  const key = custom ? customKey(text) : normalize(text)
  check(key, 'Use a letter or number.')
  // Only warn players who already know the answer. An imposter could use
  // a secret-dependent validation response to test guesses before the vote.
  if (m.card(s, id).word) {
    const reveals = custom ? key.includes(s.entry.id) : matches(s.entry, text)
    check(!reveals, 'That is the secret word. Try another clue.')
  }
  return text
}
export function shareClues(s) {
  if (s.settings.anonymous)
    return s.clues.map((pass, i) =>
      s.phase === 'Clues' && i === s.pass - 1 ? [] : pass.map(({ text }) => ({ text })),
    )
  return s.clues.map((pass, index) =>
    pass.map((c) => {
      if (s.phase === 'Clues' && s.settings.system === 'Simultaneous' && index === s.pass - 1)
        return { id: c.id }
      return c
    }),
  )
}
