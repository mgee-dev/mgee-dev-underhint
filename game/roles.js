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
// A soft preference keeps consecutive imposters possible, so a past role is no alibi.
export function assign(ids, count, previous = []) {
  const pool = [...ids]
  return Array.from({ length: count }, () => {
    const weighted = pool.flatMap((id) => (previous.includes(id) ? [id] : [id, id]))
    const id = weighted[random(weighted.length)]
    pool.splice(pool.indexOf(id), 1)
    return id
  })
}
