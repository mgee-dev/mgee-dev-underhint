import { random } from './roles.js'
import { eligible } from './filters.js'
import { groups } from './hints.js'

const remember = (list, id, limit) => {
  const i = list.indexOf(id)
  if (i !== -1) list.splice(i, 1)
  list.push(id)
  if (list.length > limit) list.splice(0, list.length - limit)
}
export const historyLimit = 5000
const pick = (list, rng) => list[rng(list.length)]
// Prefer unseen items. Once exhausted, reopen the oldest fifth of this filtered
// pool, never reset the entire session. Cross-mode overlap is checked separately.
function candidate(pool, used, recent, rng) {
  const seen = new Set(used)
  const fresh = [],
    older = [],
    overlap = []
  for (const e of pool) {
    const blocked = e.concepts
      ? e.concepts.some((id) => recent.includes(id))
      : recent.includes(e.id)
    if (blocked) overlap.push(e)
    else if (seen.has(e.id)) older.push(e)
    else fresh.push(e)
  }
  if (fresh.length) return pick(fresh, rng)
  const age = new Map(used.map((id, i) => [id, i]))
  const rank = (e) => age.get(e.id) ?? -1
  if (older.length) {
    older.sort((a, b) => rank(a) - rank(b))
    return pick(older.slice(0, Math.ceil(older.length / 5)), rng)
  }
  // Small pools can fit entirely inside the exclusion window. Prefer the
  // least recent overlap, including both halves of a previously drawn pair.
  const last = (e) =>
    e.concepts ? Math.max(...e.concepts.map((id) => recent.indexOf(id))) : recent.indexOf(e.id)
  overlap.sort((a, b) => last(a) - last(b) || rank(a) - rank(b))
  const window = overlap.slice(0, Math.max(2, Math.ceil(overlap.length / 5)))
  const unseen = window.filter((e) => !seen.has(e.id))
  return pick(unseen.length ? unseen : window, rng)
}
function association(hints, history, rng) {
  const fresh = hints.filter((h) => !history.includes(h))
  const hint = fresh.length ? pick(fresh, rng) : history.find((h) => hints.includes(h))
  remember(history, hint, 32)
  return hint
}
export function selectContent(mode, s, state, rng = random) {
  const pool = eligible(mode, s)
  if (!pool.length) throw Error('Choose a broader content filter.')
  const recent = (state.recent ??= { concepts: [], hints: [] })
  const e = candidate(pool, state.used, recent.concepts, rng)
  remember(state.used, e.id, historyLimit)
  for (const id of e.concepts ?? [e.id]) remember(recent.concepts, id, 24)
  const { id, category } = e
  if (mode.pool === 'bank') {
    const tiers = mode.team === 'Insider' ? groups.get(e.group) : e.tiers
    const hint =
      s.hint === 'Related word' && s.difficulty !== 'Blind'
        ? association(tiers[s.difficulty], recent.hints, rng)
        : undefined
    return { id, category, word: e.word, aliases: e.aliases, hint }
  }
  const [word, other] = rng(2) ? [e.word, e.other] : [e.other, e.word]
  const hint = mode.pool === 'trios' ? association(e.hints, recent.hints, rng) : undefined
  return { id, category, word, other, hint }
}
