// Descriptive experiment, separate from deterministic CI assertions.
import { assign } from '../game/roles.js'
import { gameplayOptions } from '../game/gameplay.js'
const ids = [0, 1, 2, 3, 4, 5],
  draws = 100000
for (const method of gameplayOptions.assignment) {
  const counts = ids.map(() => 0)
  let previous = [],
    repeats = 0
  const history = []
  for (let n = 0; n < draws; n++) {
    const [seat] = assign(ids, 1, previous, method, history)
    counts[seat]++
    if (previous[0] === seat) repeats++
    previous = [seat]
    history.unshift({
      players: ids.map((id) => ({ id, role: id === seat ? 'Imposter' : 'Ordinary' })),
    })
    if (history.length > 10) history.pop()
  }
  console.log(method, counts.join(' '), 'repeats', repeats, 'of', draws - 1)
}
