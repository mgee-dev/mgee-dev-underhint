export function random(n) {
  const limit = 2 ** 32 - (2 ** 32 % n)
  let x
  do {
    x = crypto.getRandomValues(new Uint32Array(1))[0]
  } while (x >= limit)
  return x % n
}
export function shuffle(ids) {
  const copy = [...ids]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = random(i + 1)
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

// Each eligible appearance contributes expected opposition share minus actual
// assignment. Sitting out or joining late contributes nothing. Keep odds positive.
export function roleWeights(ids, method, previous = [], records = []) {
  return ids.map((id) => {
    if (method === 'Pure Random') return 1
    if (method === 'Balanced') return previous.includes(id) ? 1 : 2
    let deficit = 0
    for (const { players } of records.slice(0, 10)) {
      const player = players.find((p) => p.id === id)
      if (!player) continue
      const opposed = (p) => !['Ordinary', 'Group'].includes(p.role)
      deficit += players.filter(opposed).length / players.length - Number(opposed(player))
    }
    return Math.max(4, Math.min(12, 8 + Math.round(2 * deficit)))
  })
}
export function assign(ids, count, previous = [], method = 'Balanced', records = []) {
  const weights = roleWeights(ids, method, previous, records)
  return Array.from({ length: count }, () => {
    let ticket = random(weights.reduce((a, b) => a + b, 0))
    const i = weights.findIndex((weight) => (ticket -= weight) < 0)
    weights[i] = 0
    return ids[i]
  })
}
export function nextOrder(active, previous, style) {
  if (!previous) return [...active]
  if (style === 'Randomised') return shuffle(active)
  if (style === 'Rotating')
    return [...previous.slice(1), previous[0]].filter((id) => active.includes(id))
  return [...active]
}
