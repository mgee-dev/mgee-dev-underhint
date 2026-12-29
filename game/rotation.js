import { random, shuffle } from './roles.js'
export const rotations = ['Ordered', 'Shuffled', 'Independent random']

function cycle(ids, method, first, last) {
  if (method === 'Independent random') return [first ?? ids[random(ids.length)]]
  const order = method === 'Shuffled' ? shuffle(ids) : [...ids]
  if (first) {
    const i = order.indexOf(first)
    return [...order.slice(i), ...order.slice(0, i)]
  }
  return avoidRepeat(order, last, method)
}
function avoidRepeat(order, last, method) {
  if (order.length > 1 && order[0] === last) {
    if (method === 'Ordered') {
      order.push(order.shift())
      return order
    }
    const i = 1 + random(order.length - 1)
    ;[order[0], order[i]] = [order[i], order[0]]
  }
  return order
}
export function rotation(roster, method, index) {
  const ids = roster.map((p) => p.id)
  const first = ids[index ?? random(ids.length)]
  return { method, queue: cycle(ids, method, first), served: [], manual: index != null }
}
export function advanceMaster(r, id, ids) {
  r.last = id
  r.manual = false
  if (r.method === 'Independent random') {
    r.queue = cycle(ids, r.method)
    return
  }
  r.served.push(r.queue.shift())
  if (!r.queue.length) {
    r.queue = cycle(r.served, r.method, null, id)
    r.served = []
  }
}
export function updateRotation(r, roster, method = r.method) {
  const ids = roster.map((p) => p.id)
  const first = r.manual && ids.includes(r.queue[0]) ? r.queue[0] : null
  const changed = method !== r.method
  r.method = method
  r.served = r.served.filter((id) => ids.includes(id))
  if (method === 'Independent random') {
    r.served = []
    r.queue = cycle(ids, method, first)
    return
  }
  if (changed && method === 'Ordered' && ids.includes(r.last)) {
    ids.push(...ids.splice(0, ids.indexOf(r.last) + 1))
  }
  const due = ids.filter((id) => !r.served.includes(id))
  if (changed || !due.length) {
    if (!due.length) r.served = []
    r.queue = cycle(due.length ? due : ids, method, first, r.last)
    return
  }
  r.queue = r.queue.filter((id) => ids.includes(id))
  for (const id of due)
    if (!r.queue.includes(id)) {
      const i =
        method === 'Shuffled'
          ? random(r.queue.length + 1 - Number(!!first)) + Number(!!first)
          : r.queue.length
      r.queue.splice(i, 0, id)
    }
  if (!r.served.length) avoidRepeat(r.queue, r.last, method)
}
