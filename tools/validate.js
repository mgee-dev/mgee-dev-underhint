// Structural checks only. Subject matter, overlap and difficulty need human review.
import { categories, normalize } from '../game/words.js'
import { groups } from '../game/hints.js'
import { prompts, packs } from '../game/filters.js'
import { banks } from '../game/content.js'
import { shared } from '../game/library/shared.js'
import { historyLimit } from '../game/selection.js'
const clean = (t, n) =>
  typeof t === 'string' &&
  t.trim() === t &&
  t.length <= n &&
  normalize(t) &&
  !/[\p{Cc}\p{Cf}]/u.test(t)
export function issues({ bank, pairs, questions, trios } = banks) {
  const errors = [],
    ids = new Set(),
    names = new Map(),
    links = new Set(),
    questionsSeen = new Set()
  const expect = (condition, e, reason) => {
    if (!condition) errors.push(e.id + ' ' + reason)
  }
  const metadata = (e, prefix) => {
    expect(!ids.has(e.id) && !!e.id && e.id.startsWith(prefix), e, 'duplicate or missing ID')
    ids.add(e.id)
    expect(categories.includes(e.category) && prompts.slice(1).includes(e.level), e, 'metadata')
  }
  const checkHints = (e, list, answers, min) => {
    expect(
      Array.isArray(list) && list.length >= min && new Set(list).size === list.length,
      e,
      'hint count',
    )
    for (const h of list ?? [])
      expect(
        clean(h, 48) && !answers.some((a) => normalize(h).includes(normalize(a))),
        e,
        'invalid hint or exposed answer',
      )
  }
  if (shared.length !== groups.size) errors.push('duplicate group')
  for (const e of bank) {
    metadata(e, '')
    expect(e.id === normalize(e.word) && groups.has(e.group), e, 'word ID or group')
    const answers = [e.word, ...e.aliases]
    for (const a of answers) {
      const k = normalize(a)
      expect(clean(a, 80) && !names.has(k), e, 'duplicate or invalid name')
      names.set(k, e)
    }
    for (const level of ['Easy', 'Standard', 'Hard']) {
      checkHints(e, e.tiers?.[level], answers, 2)
      checkHints(e, groups.get(e.group)?.[level], answers, 2)
    }
  }
  for (const list of Object.values(packs))
    if (!list.length || list.some((c) => !categories.includes(c))) errors.push('invalid pack')
  for (const e of [...pairs, ...questions]) {
    const question = questions.includes(e)
    metadata(e, question ? 'q:' : 'p:')
    const both = [e.word, e.other],
      [a, b] = both.map(normalize)
    const key = [a, b].sort().join('/')
    const near = a.length === b.length && [...a].filter((ch, i) => ch !== b[i]).length <= 1
    expect(
      !near && !links.has(key) && !a.includes(b) && !b.includes(a),
      e,
      'duplicate, reversed or contained',
    )
    links.add(key)
    if (question) {
      for (const prompt of both) {
        expect(
          clean(prompt, 140) &&
            /^[A-Z][^?]+\?$/.test(prompt) &&
            !questionsSeen.has(normalize(prompt)),
          e,
          'question format or reuse',
        )
        questionsSeen.add(normalize(prompt))
      }
    } else {
      const entries = [names.get(a), names.get(b)]
      expect(
        entries.every((row, i) => row?.word === both[i]) && entries[0] !== entries[1],
        e,
        'noncanonical pair',
      )
      checkHints(
        e,
        e.hints,
        entries.flatMap((x) => (x ? [x.word, ...x.aliases] : [])),
        0,
      )
    }
  }
  if (
    new Set(trios).size !== trios.length ||
    trios.some((e) => !pairs.includes(e) || !(e.hints?.length >= 2))
  )
    errors.push('invalid Double Deception pool')
  if (ids.size > historyLimit) errors.push('review history cap')
  return errors
}
