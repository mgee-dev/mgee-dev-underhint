import { syncFilters } from './filters.js'
import { capabilities, compatible, gameplayOptions, preset } from '../game/gameplay.js'
import { rotations } from '../game/rotation.js'
import { modes } from '../game/modes.js'
import { button as btn, esc, icon, readConfig } from './components.js'

export const rotationPicker = (
  selected = 'Ordered',
  name = 'rotation',
) => `<label>Game Master rotation<select name="${name}">${rotations.map((k) => `<option ${selected === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
<small>Ordered follows the list. Shuffled gives everyone a turn per cycle. Independent random can repeat.</small>`

const tieText = (s) =>
  ({
    'Mode default': modes[s.variant].elimination
      ? 'One runoff, then a random draw.'
      : 'A tie lets the opposing team win.',
    Runoff: 'Vote again among tied players once. A second tie is drawn at random.',
    'Random draw': 'Draw immediately among tied players. With no votes, draw from all candidates.',
    'Another pass':
      'No accusation on a tie. Give one more clue each, then vote. A repeat tie or full board triggers a draw.',
  })[s.tie]
export function gameSummary(s, local = false, custom = false) {
  const c = capabilities(s, local, custom)
  const pacing =
    s.control === 'Automatic'
      ? 'Vote after ' + s.autoRounds + ' passes'
      : s.control === 'Democratic'
        ? 'Private majority · ' + (local ? 'untimed' : s.decisionTime + 's')
        : 'Host control'
  const rows = [
    ['Roles', s.assignment],
    !custom && ['Pack', s.pack === 'All' ? 'All content' : s.pack],
    !custom && ['Category', s.category === 'Random' ? 'Mixed' : s.category],
    !custom && s.excluded?.length > 0 && ['Excluded', s.excluded.join(', ')],
    !custom && ['Prompts', s.pack === 'Challenging Concepts' ? 'Hard' : s.prompt],
    local && ['Format', s.mode + ' · ' + s.system],
    !c.odd && (local || s.system === 'Sequential') && ['Clue order', s.order],
    !c.odd && ['Pacing', pacing],
    c.related && ['Difficulty', s.difficulty],
    s.quick && ['Spoken turns', 'Shared screen'],
    s.anonymous && ['Authors', 'Anonymous'],
    ['Ties', tieText(s)],
  ]
  return `<dl class="game-summary">${rows
    .filter(Boolean)
    .map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`)
    .join('')}</dl>`
}
export function syncGameplay(form, target) {
  const f = form.elements,
    local = !!f.source,
    custom = f.source?.value === 'Custom'
  syncFilters(form, readConfig(new FormData(form)), custom, target)
  const original = readConfig(new FormData(form))
  if (target?.name === 'preset' && f.preset.value !== 'Custom') {
    const selected = preset(f.preset.value, original, local, custom)
    for (const key of [
      ...Object.keys(gameplayOptions),
      'system',
      'mode',
      'clueTime',
      'discussion',
      'voting',
    ])
      f[key].value = String(selected[key])
  } else if (target && target.name !== 'preset') f.preset.value = 'Custom'
  const settings = compatible(readConfig(new FormData(form)), local, custom)
  for (const key of Object.keys(gameplayOptions)) f[key].value = String(settings[key])
  const c = capabilities(settings, local, custom)
  const visibility = {
    capacity: !local,
    quick: c.quick,
    anonymous: c.anonymous,
    order: !c.odd && (local || settings.system === 'Sequential'),
    control: !c.odd,
    autoRounds: settings.control === 'Automatic',
    decisionTime: !local && settings.control === 'Democratic',
    difficulty: c.related && (c.tiers || c.blind),
    discussion: !local && settings.control === 'Host',
    clueTime: !local,
    voting: !local,
  }
  for (const [key, show] of Object.entries(visibility)) f[key].closest('label').hidden = !show
  for (const option of f.difficulty.options) {
    option.disabled = option.hidden =
      option.value === 'Blind' ? !c.blind : option.value !== 'Standard' && !c.tiers
  }
  const extra = f.tie.querySelector('[value="Another pass"]')
  extra.disabled = extra.hidden = c.odd
  const notes = [
    settings.assignment === 'Adaptive'
      ? 'Recent role imbalances adjust the odds. Every role remains possible.'
      : settings.assignment === 'Pure Random'
        ? 'Every active player has equal odds.'
        : 'Previous opponents have half weight when replaying this mode.',
    settings.control === 'Democratic'
      ? 'One private choice each. A tie starts voting.'
      : settings.control === 'Automatic'
        ? 'Voting opens directly. Later eliminations use one pass.'
        : '',
    c.tiers
      ? 'Easy highlights a trait. Hard uses a loose association. Prompt difficulty changes the answers independently.'
      : '',
    settings.quick ? 'After private cards, pass the device only for reminders and ballots.' : '',
    settings.difficulty === 'Blind' ? 'Imposters receive no hint.' : '',
    settings.anonymous ? 'Clues are shuffled and published together without names.' : '',
    tieText(settings),
  ]
  form.querySelector('.rule-note').textContent = notes.filter(Boolean).join(' ')
}

export function decisions(v) {
  if (!v.id)
    return (
      '<p>Decide in private. A tie starts voting.</p>' +
      btn('start-decisions', 'Decide privately', 'lock', 'primary')
    )
  if (!v.wait.includes(v.id))
    return `<p class="notice confirmed">${icon('check')}Decision locked</p>`
  return `<small>One private decision each. A tie starts voting.</small>
 <div class="decide">${btn('decide-more', 'Another clue round', 'plus')}${btn('decide-vote', 'Start voting', 'lock', 'primary')}</div>`
}

export function spokenBoard(v) {
  const name = (id) => esc(v.players.find((p) => p.id === id).name)
  return `<div class="spoken-board"><h2>${name(v.wait[0])}</h2>
 <p class="clue-progress">Clue Round ${v.pass} · Give a clue aloud</p>
 ${btn('next-speaker', 'Clue given', 'check', 'primary')}
 <ol>${v.turns.map((id) => `<li class="${v.wait.includes(id) ? 'speaking' : ''}">${name(id)} ${v.wait.includes(id) ? ' · Now' : v.clues.at(-1).some((c) => c.id === id) ? icon('check') : ''}</li>`).join('')}</ol>
 <form id="reminder"><label>Private role reminder<select name="who">${v.turns.map((id) => `<option value="${esc(id)}" ${v.wait.includes(id) ? 'selected' : ''}>${name(id)}</option>`).join('')}</select></label><button>${icon('lock')}Pass privately</button></form></div>`
}
