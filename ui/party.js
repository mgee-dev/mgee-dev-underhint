import { rotationPicker, gameSummary } from './gameplay.js'
import { modes, minimum } from '../game/modes.js'
import { available, headcount } from '../game/party.js'
import { columns } from '../game/standings.js'
import { badge } from './presentation.js'
import { button as btn, icon, esc, submit, config, field } from './components.js'
import { summary } from './mode.js'

export const format = () => `<div class="format"><label>Party format<select name="length">
<option value="0">Casual · unlimited</option>${[3, 5, 10].map((n) => `<option value="${n}">Tournament · ${n} matches</option>`).join('')}
<option value="custom">Tournament · custom</option></select></label>
<label>Matches<input type="number" name="customLength" inputmode="numeric" value="7" min="1" max="999"></label></div>`
export const lengthOf = (data) =>
  Number(data.get('length') === 'custom' ? data.get('customLength') : data.get('length'))
export function progress(v) {
  const { length, completed } = v.party
  if (!length) return ''
  return `<div class="series"><span>${icon('trophy')} Tournament · ${completed} of ${length} complete</span>
  <progress aria-label="Matches completed" value="${completed}" max="${length}"></progress>
  <span>${length - completed} remaining</span></div>`
}
export function champion(v) {
  const { champions, standings } = v.party
  if (!champions) return ''
  const names = standings
    .filter((p) => champions.includes(p.id))
    .map((p) => esc(p.name))
    .join(' &amp; ')
  return `<div class="champion">${icon('trophy')}<small>${champions.length > 1 ? 'Joint tournament champions' : 'Tournament champion'}</small><h2>${names}</h2><b>${standings[0].total[1]} wins · ${v.party.completed} matches</b></div>`
}
function grid(choices, fieldName, selected) {
  return `<div class="options">${Object.keys(modes)
    .map((key) => {
      const enabled = choices.includes(key)
      return `<label data-mode="${key}"><input type="radio" name="${fieldName}" value="${key}" ${key === selected ? 'checked' : ''} ${enabled ? '' : 'disabled'}>${badge(key)}${key}<small>${modes[key].min}+ players</small></label>`
    })
    .join('')}</div>`
}
export function chooser(v) {
  const { method, avoid } = v.party
  const choices = available(v)
  const preset = choices.includes(v.settings.variant) ? v.settings.variant : choices[0]
  return `<form id="selection">
  <label>Selection method<select name="method">${['Manual', 'Random', 'Democratic'].map((key) => `<option value="${key}" ${key === method ? 'selected' : ''}>${key}</option>`).join('')}</select></label>
  <div class="manual">${grid(choices, 'variant', preset)}<div class="mode-info" aria-live="polite">${summary(modes[preset])}</div>${submit('Select mode', 'check')}</div>
  <div class="draw"><label class="choice"><input type="checkbox" name="avoid" ${avoid ? 'checked' : ''}>Avoid the last mode</label><small>Each eligible mode has the same chance.</small>${submit('Draw a mode', 'check')}</div>
  <div class="democratic"><p>One private vote per active player. Ties are drawn at random. ${v.id ? 'Voting closes after 45 seconds.' : 'Pass the device when your name appears.'}</p>${submit('Open mode vote', 'lock')}</div>
  </form>`
}
export function readChoice(data) {
  return { method: data.get('method'), variant: data.get('variant'), avoid: data.has('avoid') }
}
export function partyChange(target) {
  const form = target.form
  if (form?.id === 'selection' && target.name === 'variant')
    form.querySelector('.mode-info').innerHTML = summary(modes[target.value])
  if (target.name === 'length') form.elements.customLength.disabled = target.value !== 'custom'
}
export function poll(v, local = false) {
  const { cast, total, choices, canVote } = v.poll
  return `<section class="panel center poll">
  ${local ? '<h2>' + esc(v.players.find((p) => p.id === v.id).name) + '</h2>' : ''}
  <h3>What should we play next?</h3>
  <div class="progress"><progress aria-label="Mode votes" value="${cast}" max="${total}"></progress><small>${cast} of ${total} votes locked</small></div>
  ${canVote ? `<form id="modeVote">${grid(choices, 'text')}<small>Choose privately. A locked vote is final.</small>${submit(local ? 'Lock vote &amp; pass' : 'Lock vote', 'lock', true)}</form>` : '<p class="notice">Waiting for the remaining votes.</p>'}
  ${local ? btn('hide', 'Hide my screen', 'lock', 'plain') : '<small>A tie is drawn at random. Missing votes are skipped.</small>'}
  ${local ? '<div id="error" role="alert"></div>' : ''}</section>`
}

export function nextMode(v, host) {
  return `<div class="next-mode"><div>${badge(v.settings.variant)}<div><small>Next game · ${v.party.method}</small><h3>${esc(v.settings.variant)}</h3></div></div>
    ${host ? btn('choose-mode', 'Choose mode', 'gear', '', !available(v).length) : ''}</div>`
}
const labels = [
  'Played',
  'Wins',
  'Group wins',
  'Opposing wins',
  'Correct votes',
  'Final guesses won',
  'Game Master',
]
function standing(row) {
  const {
    total: [played, wins],
    name,
    left,
    modes: stats,
  } = row
  const line = (values) =>
    `<dl>${columns.map((_, i) => `<dt>${labels[i]}</dt><dd>${values[i]}</dd>`).join('')}<dt>Win rate</dt><dd>${values[0] ? Math.round((values[1] * 100) / values[0]) + '%' : '—'}</dd></dl>`
  return `<details><summary><span>${esc(name)}${left ? ' · Left' : ''}</span><b>${wins} / ${played}</b></summary>
    ${line(row.total)}${Object.entries(stats ?? {})
      .map(
        ([key, values]) =>
          `<details data-mode="${esc(key)}"><summary>${badge(key)}${esc(key)}</summary>${line(values)}</details>`,
      )
      .join('')}</details>`
}
function report(r) {
  return `<details data-mode="${esc(r.variant)}"><summary><span>${badge(r.variant)} #${r.round} · ${esc(r.variant)}<small>${esc(r.team)} won</small></span></summary>
  <p>${r.accused ? (r.drawn ? 'Drawn after tie' : 'Accused') + ' · ' + esc(r.players.find((p) => p.id === r.accused)?.name) : 'No clear vote'}</p>
  ${r.players
    .map(
      (p) => `<div class="record"><strong>${esc(p.name)} · ${esc(p.role)}</strong>
    <small>${p.vote ? 'Voted for ' + esc(r.players.find((x) => x.id === p.vote)?.name) : 'No final vote'}${p.correct ? ' · +1 correct' : ''}${p.steal ? ' · +1 steal' : ''}</small>
    <b>${p.won ? '+1 win' : '—'}</b></div>`,
    )
    .join('')}
  ${r.master ? '<p>' + esc(r.master.name) + ' · Game Master (+1 appearance)</p>' : ''}</details>`
}
export function overall(v) {
  if (!v.party?.standings || !v.party.completed) return ''
  return `<details class="ledger overall"><summary>Party standings · All modes</summary><small>Wins / played · Equal wins share the lead</small>${v.party.standings.map(standing).join('')}</details>`
}
export function ledger(v) {
  const { standings, records, completed } = v.party
  if (!completed) return ''
  return `<div class="split ledger"><section class="panel"><h3>${icon('trophy')}Party standings</h3>
    <small>Wins / played · One win per winning player. Equal wins share the lead. Expand a name for statistics.</small>
    <div>${standings.map(standing).join('')}</div></section>
    <section class="panel"><h3>${icon('time')}Match history</h3><small>Latest ${records.length} of ${completed} · Each player listed earned one match played. Votes show the final ballot.</small>
    <div>${records.map(report).join('')}</div></section></div>`
}
export function recap(v, local = false) {
  return `<div class="recap">${champion(v)}${ledger(v)}${local ? btn('quit', 'End local game', '', 'primary') : ''}</div>`
}

export function localLobby(v) {
  const needed = minimum(v.settings) - headcount(v)
  const master = v.players.find((p) => p.id === v.party.next)
  return `<section class="room" data-mode="${v.settings.variant}">
  <div class="bar"><h2>Party lobby</h2>${btn('quit', 'End party', '', 'plain')}</div>
  ${progress(v)}${nextMode(v, true)}
  <div class="split">
    <section class="panel"><h3>${icon('users')}Participants <small>${v.players.length}</small></h3>
    ${v.players
      .map(
        (
          p,
        ) => `<div class="player-edit"><b>${esc(p.name)}${p === master ? ' <em>Game Master</em>' : ''}</b>
      ${btn('rename-' + p.id, 'Rename', '', 'plain')}<button type="button" class="icon" data-do="remove-${p.id}" aria-label="Remove ${esc(p.name)}">${icon('close')}</button></div>`,
      )
      .join('')}
    <form id="add">${field('name', 'Add participant', 18, 'Nickname')}${submit('Add', 'plus')}</form></section>
    <section class="panel"><h3>Match settings</h3><div class="mode-info">${summary(modes[v.settings.variant])}</div>
    <label>Word Source<select name="partySource"><option>Random</option><option ${master ? 'selected' : ''}>Custom</option></select></label>
    ${master ? rotationPicker(v.party.rotation, 'partyRotation') : ''}
    ${v.party.first ? `<label>First Game Master<select name="partyFirst">${v.players.map((p) => `<option value="${p.id}" ${p === master ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` : ''}
    <small>${headcount(v)} active players${master ? ' · ' + esc(master.name) + ' sets the prompts' : ''}</small>
    ${gameSummary(v.settings, true, !!master)}
    ${btn('match-settings', 'Advanced settings', 'gear')}
    ${needed > 0 ? '<p>Need ' + needed + ' more active player' + (needed === 1 ? '' : 's') + '.</p>' : ''}
    ${btn('begin', master ? 'Pass to Game Master' : 'Start game', 'enter', 'primary', needed > 0)}</section>
  </div><p id="error" role="alert"></p>${ledger(v)}</section>`
}
export const localSettings = (v) => `<form id="match-settings">
<input type="hidden" name="variant" value="${v.settings.variant}"><input type="hidden" name="source" value="${v.party.source}">
<div class="mode-info" hidden></div>${config(v.settings)}
${submit('Save settings')}</form>`
