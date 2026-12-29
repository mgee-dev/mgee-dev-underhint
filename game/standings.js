import { rules } from './modes.js'

// Compact per-mode rows keep the lobby well below the transport frame limit.
export const columns = ['rounds', 'wins', 'ordinary', 'imposter', 'correct', 'steals', 'masters']
export const maxMembers = 48
export const newParty = () => ({
  length: 0,
  completed: 0,
  method: 'Manual',
  avoid: true,
  source: 'Random',
  records: [],
  departed: [],
  preferences: {},
})
export const finished = (party) => party.length > 0 && party.completed >= party.length

function member(p, variant) {
  const modes = {}
  const total = columns.map(() => 0)
  for (const [key, stats] of Object.entries({ ...p.history, [variant]: p })) {
    if (!stats.rounds && !stats.masters) continue
    modes[key] = columns.map((k, i) => {
      total[i] += stats[k] || 0
      return stats[k] || 0
    })
  }
  return { id: p.id, name: p.name, modes, total }
}

export function archive(s, p) {
  const row = member(p, s.settings.variant)
  if (Object.keys(row.modes).length) s.party.departed.push({ ...row, left: true })
}

export function recordMatch(s) {
  const { party, master } = s
  if (master) {
    master.masters++
    party.customPlayed = true
    const rotation = party.rotation
    rotation.served.push(rotation.queue.shift())
    if (!rotation.queue.length) {
      rotation.queue = rotation.served
      rotation.served = []
    }
  }
  const m = rules(s)
  const record = {
    round: s.round,
    variant: s.settings.variant,
    team: s.spyWin ? m.team : m.team === 'Insider' ? 'Group' : 'Ordinary players',
    accused: s.accused,
    drawn: !!s.drawn,
    players: s.players.map(({ id, name }) => ({
      id,
      name,
      role: m.role(s, id),
      vote: s.votes[id] ?? null,
      won: s.spies.includes(id) === s.spyWin,
      correct: s.correct.includes(id),
      steal: s.steal && id === s.accused,
    })),
  }
  if (master) record.master = { id: master.id, name: master.name }
  party.completed = s.round
  party.last = s.settings.variant
  party.records.unshift(record)
  const bytes = () => new TextEncoder().encode(JSON.stringify(party.records)).length
  while (party.records.length > 10 || bytes() > 22 * 1024) party.records.pop()
}

export function partyView(s) {
  const { length, completed, source, method, avoid, records, departed, rotation } = s.party
  const result = { length, completed }
  if (!['Lobby', 'Results', 'Mode vote', 'Summary'].includes(s.phase)) return result
  Object.assign(result, { source, method, avoid })
  if (rotation && source === 'Custom') {
    result.next = rotation.queue[0]
    result.first = !s.party.customPlayed
  }
  if (s.phase === 'Mode vote') return result
  const roster = s.master ? [...s.players, s.master] : s.players
  const rows = roster.map((p) => member(p, s.settings.variant)).concat(departed)
  // The ranking has one criterion in every mode: one win per winning player.
  rows.sort((a, b) => b.total[1] - a.total[1])
  result.standings = s.phase !== 'Results' ? rows : rows.map(({ modes, ...row }) => row)
  if (s.phase !== 'Results') result.records = records
  if (finished(s.party))
    result.champions = rows
      .filter((p) => p.total[0] && p.total[1] === rows[0].total[1])
      .map((p) => p.id)
  return result
}
