import { rules } from './modes.js'
import { matches } from './words.js'
export function leaders(votes) {
  const counts = {}
  for (const id of Object.values(votes)) counts[id] = (counts[id] || 0) + 1
  const top = Object.keys(counts).filter((id) => counts[id] === Math.max(...Object.values(counts)))
  return top
}
export function tally(votes) {
  const top = leaders(votes)
  return top.length === 1 ? top[0] : null
}
export function score(s, guess = '') {
  const hit = s.spies.includes(s.accused)
  const steal = hit && !!guess && matches(s.entry, guess)
  s.spyWin = rules(s).outcome(s) || steal
  s.guess = guess
  s.steal = steal
  for (const p of s.players) {
    p.rounds++
    if (s.correct.includes(p.id)) p.correct++
    if (steal && p.id === s.accused) p.steals++
    if (s.spies.includes(p.id) === s.spyWin) {
      p.wins++
      p[s.spyWin ? 'imposter' : 'ordinary']++
    }
  }
}
export const ranking = (players) =>
  [...players].sort((a, b) => b.wins - a.wins || b.correct - a.correct || b.steals - a.steals)

// Retain independent standings for each mode, private to the host until selected.
export function switchScores(s, variant) {
  for (const p of s.players) {
    p.history ??= {}
    const stats = ['rounds', 'wins', 'ordinary', 'imposter', 'correct', 'steals']
    p.history[s.settings.variant] = Object.fromEntries(stats.map((key) => [key, p[key]]))
    for (const key of stats) p[key] = p.history[variant]?.[key] ?? 0
  }
}
