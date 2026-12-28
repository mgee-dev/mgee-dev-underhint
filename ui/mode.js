import { modes, rules } from '../game/modes.js'
import { esc, field, button as btn } from './components.js'

export function picker(value = 'Classic') {
  return `<div class="mode-picker"><label>Game mode<select name="variant">${Object.keys(modes)
    .map((key) => `<option ${value === key ? 'selected' : ''}>${key}</option>`)
    .join('')}</select></label><div class="mode-info" aria-live="polite"></div></div>`
}
export function summary(m) {
  return `<small>${m.min}–12 players · ${m.level}</small><p>${m.description}</p><b>How to win</b><br>${m.win}`
}
export function syncMode(form) {
  const f = form.elements,
    m = modes[f.variant.value]
  const custom = f.source?.value === 'Custom'
  const capacity = f.capacity ?? f.count
  for (const option of capacity.options)
    option.disabled = Number(option.value) < m.min + Number(custom)
  if (Number(capacity.value) < m.min + Number(custom))
    capacity.value = String(m.min + Number(custom))
  form.querySelector('.mode-info').innerHTML = summary(m)
  for (const key of ['category', 'hint', 'mode', 'system', 'imposters', 'undercover', 'final']) {
    f[key].closest('label').hidden =
      Object.hasOwn(m.fixed, key) || (custom && ['category', 'hint'].includes(key))
  }
  const title = f.imposters.closest('label').firstChild
  title.textContent = m.pool === 'pairs' ? 'Undercover players' : 'Imposters'
  const odd = m.pool === 'questions'
  if (f.clueTime)
    f.clueTime.closest('label').firstChild.textContent = odd ? 'Answer timer' : 'Clue timer'
  form.querySelector('.flow-note').textContent = odd
    ? 'One private typed answer each. Answers are revealed together.'
    : 'Give at least two rounds of clues. Simultaneous clues must be typed.'
  const limit = Math.floor((Number(capacity.value) - Number(custom) - 1) / 2)
  const double = m.pool === 'trios'
  for (const [select, max] of [
    [f.imposters, limit - Number(double)],
    [f.undercover, double ? limit - Math.min(limit - 1, Number(f.imposters.value)) : 1],
  ]) {
    for (const o of select.options) o.disabled = Number(o.value) > max
    if (Number(select.value) > max) select.value = String(max)
  }
}
export function customFields(m) {
  const q = m.pool === 'questions',
    paired = m.pool !== 'bank'
  const info =
    m.team === 'Insider'
      ? 'Only the Insider sees the word. The group gets your hint.'
      : q
        ? 'Write two questions with the same answer type, such as two questions about animals.'
        : paired
          ? 'Choose closely related words. Keep both words out of any hint.'
          : 'Ordinary players see the secret word. Imposters see only your hint.'
  return `<p>Keep this screen private. ${info}</p>
  <form id="custom-word" autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="off">
  ${field('word', q ? 'Majority question' : 'Secret word', q ? 140 : 80)}
  ${field('hint', q ? 'Other question' : paired ? 'Alternative word' : m.team === 'Insider' ? 'Group hint' : 'Imposter hint', q ? 140 : paired ? 80 : 48)}
  ${m.pool === 'trios' ? field('third', 'Shared hint for imposters', 48) : ''}
  <small>Hiding this screen clears your entry.</small>
  <button class="primary">Lock &amp; pass</button></form>`
}
export function history(v) {
  if (!v.out?.length) return ''
  return (
    '<div class="out-list"><small>Eliminated · spectating</small>' +
    v.out
      .map(
        (x) =>
          '<div>' +
          esc(v.players.find((p) => p.id === x.id).name) +
          (x.role ? ' · ' + esc(x.role) : '') +
          (x.drawn ? ' · drawn after tie' : '') +
          '</div>',
      )
      .join('') +
    '</div>'
  )
}
export function discussion(v, host, end) {
  const m = rules(v)
  if (!host)
    return v.deadline
      ? '<small>Voting starts when time runs out unless the host acts first.</small>'
      : '<small>Waiting for the host.</small>'
  const extra =
    m.passes === 1
      ? ''
      : v.canExtend
        ? btn('another', 'Another clue round')
        : '<p>The clue board is full.</p>'
  return extra + btn(end, 'Start voting', 'lock', 'primary')
}
export const majority = (v) =>
  v.majority ? `<p class="notice">Majority question · ${esc(v.majority)}</p>` : ''
export function ballotTitle(v) {
  const m = rules(v)
  return v.runoff
    ? 'Runoff · choose a tied player'
    : 'Vote for ' +
        (m.target === 'Undercover' ? 'an undercover player' : 'an ' + m.target.toLowerCase())
}
export function reveal(v) {
  const m = rules(v),
    r = v.result,
    q = m.pool === 'questions'
  const name = (id) => esc(v.players.find((p) => p.id === id)?.name)
  const winner = r.spyWin
    ? m.team === 'Insider'
      ? 'Insider wins'
      : m.team + ' win'
    : m.team === 'Insider'
      ? 'Group wins'
      : 'Ordinary players win'
  const reason = m.elimination
    ? r.spyWin
      ? 'The opposing team reached parity.'
      : 'All opponents were eliminated.'
    : r.steal
      ? 'The final guess stole the win.'
      : r.accused
        ? name(r.accused) + ' was accused.'
        : 'No clear vote.'
  const items = [
    [q ? 'Majority question' : 'Secret word', r.word],
    [q ? 'Other question' : 'Alternative word', r.other],
    ['Hint', r.hint],
    ['Final guess', r.guess],
  ]
  return `<h2>${winner}</h2><p>${reason}</p><dl>${items
    .filter(([, value]) => value)
    .map(([label, value]) => `<dt>${label}</dt><dd>${esc(value)}</dd>`)
    .join('')}</dl>
  ${history(v)}<h3>Roles &amp; final votes</h3>${v.order.map((id) => `<div class="row"><b>${name(id)} <em>${esc(r.roles[id])}</em></b><span>${r.votes[id] ? '→ ' + name(r.votes[id]) : r.voters.includes(id) ? 'Abstained' : 'Spectator'}</span></div>`).join('')}`
}
