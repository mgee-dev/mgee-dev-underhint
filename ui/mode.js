import { syncGameplay, decisions } from './gameplay.js'
import { badge } from './presentation.js'
import { modes, rules } from '../game/modes.js'
import { esc, field, button as btn, icon, submit } from './components.js'

export function picker(value = 'Classic') {
  return `<fieldset class="mode-picker"><legend>Game mode</legend><div class="options">${Object.keys(
    modes,
  )
    .map(
      (key) =>
        `<label data-mode="${key}"><input type="radio" name="variant" value="${key}" ${value === key ? 'checked' : ''}>${badge(key)}${key}</label>`,
    )
    .join('')}</div><div class="mode-info" aria-live="polite"></div></fieldset>`
}
export function summary(m) {
  return `<small>${icon('users')}${m.min}–12 players · ${m.level}</small><p>${m.description}</p><b>How to win</b> · ${m.win}`
}
export function syncMode(form, target) {
  const f = form.elements,
    m = modes[f.variant.value]
  const custom = f.source?.value === 'Custom'
  const extra = Number(custom && form.id !== 'match-settings')
  const capacity = f.count ?? f.capacity
  for (const option of capacity.options) option.disabled = Number(option.value) < m.min + extra
  if (Number(capacity.value) < m.min + extra) capacity.value = String(m.min + extra)
  if (form.dataset.mode !== f.variant.value) {
    form.dataset.mode = f.variant.value
    form.querySelector('.mode-info').innerHTML = summary(m)
  }
  f.mode.querySelector('[value=Spoken]').disabled = false
  if (!m.fixed.system && f.system.value === 'Simultaneous' && f.mode.value === 'Spoken')
    f.mode.value = 'Typed'
  syncGameplay(form, target)
  const together = !m.fixed.system && f.system.value === 'Simultaneous'
  f.mode.querySelector('[value=Spoken]').disabled = together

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
  const limit = Math.floor((Number(capacity.value) - extra - 1) / 2)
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
  if (v.settings.control === 'Democratic') return decisions(v)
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
  return '<div class="decide">' + extra + btn(end, 'Start voting', 'lock', 'primary') + '</div>'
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

export function ballot(v, local = false) {
  const cast = v.active.length - v.wait.length
  const voting = v.wait.includes(v.id)
  const choices = v.players
    .filter((p) => p.id !== v.id && v.candidates.includes(p.id))
    .map(
      (p) =>
        `<label class="choice"><input type="radio" name="text" value="${esc(p.id)}" required>${esc(p.name)}${icon('check')}</label>`,
    )
    .join('')
  return `<h3>${ballotTitle(v)}</h3>${majority(v)}
  <div class="progress"><progress value="${cast}" max="${v.active.length}" aria-label="Votes locked"></progress><small>${cast} of ${v.active.length} votes locked</small></div>
  ${v.runoff || v.retryPass ? '<p>Another tie is settled by a random draw.</p>' : ''}
  ${voting ? `<form id="vote"><small>Choose privately. Locking your vote is final.</small><div class="ballot">${choices}</div>${submit(local ? 'Lock vote &amp; pass' : 'Lock vote', 'lock', true)}</form>` : `<p role="status" class="notice confirmed">${icon('check')}Your vote is locked</p>`}`
}
export function enableVote(form) {
  if (['vote', 'modeVote'].includes(form?.id))
    form.querySelector('button').disabled = !form.elements.text.value
}

export function reveal(v, actions) {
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
      : !r.accused
        ? 'No clear vote.'
        : r.spyWin
          ? 'The group chose the wrong player.'
          : 'The group caught their target.'
  const items = [
    [q ? 'Majority question' : 'Secret word', r.word],
    [q ? 'Other question' : 'Alternative word', r.other],
    [m.team === 'Insider' ? 'Group hint' : 'Hint', r.hint],
    ['Final guess', r.guess],
  ]

  const votes = Object.values(r.votes)
  const total = (id) => votes.filter((x) => x === id).length
  return `<div class="finish">
    <div class="verdict">${r.drawn ? 'Drawn after tie · ' : ''}${r.accused ? (m.elimination ? 'Eliminated' : 'Accused') + ' · <b>' + name(r.accused) + '</b>' : 'No accusation'}</div>
    <div class="winner">${icon('trophy')}<h2>${winner}</h2><p>${reason}</p></div>
    ${btn('skip-motion', 'Skip reveal', '', 'plain skip-motion')}</div>
    <dl class="answers">${items
      .filter(([, value]) => value)
      .map(([label, value]) => `<dt>${label}</dt><dd>${esc(value)}</dd>`)
      .join('')}</dl>
    ${actions}${history(v)}<section class="tally"><h3>Roles &amp; final votes</h3>
    <div class="key"><span>Player / Role</span><span>Voted for</span><span>Votes</span></div>
    ${[...v.order]
      .sort((a, b) => total(b) - total(a))
      .map(
        (id) =>
          `<div class="row"><div><b>${name(id)}</b><em class="${r.spies.includes(id) ? 'enemy' : ''}">${esc(r.roles[id])}</em></div><span>${r.votes[id] ? name(r.votes[id]) : r.voters.includes(id) ? 'Abstained' : 'Spectator'}</span><b>${total(id)}</b></div>`,
      )
      .join('')}</section>`
}
