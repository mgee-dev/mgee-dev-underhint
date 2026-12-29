import { rotationPicker, spokenBoard, decisions } from './gameplay.js'
import {
  format,
  lengthOf,
  chooser,
  readChoice,
  partyChange,
  localLobby,
  localSettings,
  poll,
  champion,
  progress,
  recap,
  overall,
} from './party.js'
import { present, skipMotion, badge } from './presentation.js'
import {
  picker,
  syncMode,
  customFields,
  discussion,
  history,
  majority,
  ballot,
  enableVote,
  reveal,
} from './mode.js'
import { modes } from '../game/modes.js'
import { localGame } from '../game/local.js'
import { options, defaults } from '../game/room.js'
import {
  esc,
  button as btn,
  submit,
  field,
  icon,
  readConfig,
  symbol,
  config,
} from './components.js'
import { role, scores, notebook } from './screens.js'
import { load, applyPrefs } from './settings.js'

const dialog = document.querySelector('dialog')
const main = document.querySelector('main')
applyPrefs(load())
let game, selectedMode, lastPublic
const name = (v, id) => esc(v.players.find((p) => p.id === id)?.name)
const select = (key, label, values, initial) =>
  '<label>' +
  label +
  '<select name="' +
  key +
  '">' +
  values
    .map(
      (x) =>
        '<option value="' +
        esc(x) +
        '"' +
        (x === initial ? ' selected' : '') +
        '>' +
        esc(x === true ? 'Enabled' : x === false ? 'Disabled' : x) +
        '</option>',
    )
    .join('') +
  '</select></label>'
const error = (msg) => {
  const el = dialog.open ? dialog.querySelector('[role=alert]') : main.querySelector('#error')
  if (el) el.textContent = msg
}
const panel = (html) =>
  '<section class="panel center local-panel">' +
  html +
  '<div id="error" role="alert"></div></section>'
function masterChoices() {
  const select = main.querySelector('[name=firstMaster]')
  if (select.disabled) return
  const selected = select.value
  const inputs = [...main.querySelectorAll('#names input')]
  select.replaceChildren(
    new Option('Random', ''),
    ...inputs.map((input, i) => {
      const name = input.value.trim() || 'Player ' + (i + 1)
      return new Option(name === 'Random' ? name + ' (Player ' + (i + 1) + ')' : name, i)
    }),
  )
  select.value = selected !== '' && Number(selected) < inputs.length ? selected : ''
}
function names() {
  const { count, source } = main.querySelector('#setup').elements
  const custom = source.value === 'Custom'
  const active = Number(count.value) - Number(custom)
  const old = [...main.querySelectorAll('#names input')].map((el) => el.value)
  main.querySelector('#names').innerHTML = Array.from({ length: Number(count.value) }, (_, i) => {
    const label = 'Player ' + (i + 1)
    return field('p' + i, label, 18, 'Nickname', old[i] ?? label)
  }).join('')
  masterChoices()
  main.querySelector('.master-field strong').textContent =
    active + ' active players + 1 Game Master'
}
function wordSource(target) {
  const form = main.querySelector('#setup')
  const custom = form.elements.source.value === 'Custom'
  const count = form.elements.count
  const total = Number(count.value)
  const sizes = options.capacity.map((n) => n + Number(custom))
  count.replaceChildren(...sizes.map((n) => new Option(n, n)))
  count.value = String(Math.max(sizes[0], Math.min(sizes.at(-1), total)))
  form.querySelector('.count-label').textContent = custom ? 'Total participants' : 'Active players'
  form.querySelector('.master-field').hidden = !custom
  form.elements.firstMaster.disabled = !custom
  syncMode(form, target)
  names()
  form.querySelector('button').innerHTML = custom
    ? icon('lock') + 'Pass to Game Master'
    : icon('check') + 'Start game'
  error('')
}
function setHandoff(covered) {
  document.documentElement.classList.toggle('local-handoff', covered)
  document.querySelector('meta[name="theme-color"]').content = covered ? '#000000' : '#111110'
}
function setup() {
  setHandoff(false)
  game = null
  lastPublic = null
  const mode = new URLSearchParams(location.search).get('mode')
  main.innerHTML = panel(`
    <small class="accent">One device</small><h2>Pass &amp; Play</h2>
    <p>Pass the device to the person named on the black screen. Tap your name when everyone else is looking away.</p>
    <form id="setup"><div class="setup-mode">${format()}${picker(Object.hasOwn(modes, mode) ? mode : undefined)}
      <div class="grid">
        ${select('source', 'Word Source', ['Random', 'Custom'], 'Random')}
        ${select('count', '<span class="count-label">Active players</span>', options.capacity, 5)}
      </div>
      </div><div class="roster"><h3>${icon('users')}Participants</h3><div id="names" class="grid"></div>
      <div class="master-field" hidden>
        <strong></strong>
        <label>First Game Master<select name="firstMaster"></select></label>
        <small>Choose who starts or leave it random. The Game Master prepares the private cards and sits out. Rotation advances after a completed Custom match.</small>${rotationPicker()}
      </div></div>
      <details><summary>Advanced settings</summary>${config(defaults)}<small>Local rounds have no timers.</small></details>
      ${submit('Start game', 'check')}
    </form>`)
  wordSource()
}
function render() {
  if (!game) return setup()
  const v = game.view()
  setHandoff(v.handoff)
  if (v.handoff) {
    // Remove the previous private screen from the DOM before passing the device.
    lastPublic = null
    main.innerHTML = btn('reveal', esc(v.name), 'lock', 'primary')
    window.scrollTo(0, 0)
    return
  }
  if (v.phase === 'Summary' || v.phase === 'Lobby' || v.phase === 'Mode vote') {
    selectedMode = v.settings.variant
    main.innerHTML =
      v.phase === 'Lobby'
        ? localLobby(v)
        : v.phase === 'Summary'
          ? recap(v)
          : `<div data-mode="${selectedMode}">${poll(v, true)}</div>`
    present(main, v, lastPublic)
    lastPublic = { phase: v.phase, stage: v.stage }
    window.scrollTo(0, 0)
    return
  }
  const odd = selectedMode === 'Odd Question'
  const heading =
    (v.phase === 'Results' ? '' : history(v)) +
    '<small class="accent">' +
    badge(selectedMode) +
    selectedMode +
    ' · Match ' +
    v.round +
    ' · ' +
    (odd && v.phase === 'Clues' ? 'Answers' : esc(v.phase)) +
    '</small>'
  const hide = btn('hide', 'Hide my screen', 'lock', 'plain')
  let html = ''
  switch (v.phase) {
    case 'Choose word':
      html = `
        <small class="accent">Game Master · Round ${v.round}</small>
        <h2>${esc(v.name)}</h2>
        ${customFields(modes[selectedMode])}
        ${hide}`
      break
    case 'Role':
      html =
        heading +
        '<h2>' +
        name(v, v.id) +
        '</h2>' +
        role(v) +
        btn('confirm', 'Hide &amp; pass', 'check', 'primary') +
        hide
      break
    case 'Clues':
      if (v.settings.quick) {
        html =
          heading +
          (v.reminder
            ? '<h2>' +
              name(v, v.id) +
              '</h2>' +
              role(v) +
              btn('resume', 'Back to spoken turns', 'check', 'primary') +
              hide
            : spokenBoard(v))
        break
      }
      html =
        heading +
        '<h2>' +
        name(v, v.id) +
        '</h2><p class="clue-progress">Clue Round ' +
        v.pass +
        '</p>' +
        role(v)
      if (odd) {
        html =
          heading +
          '<h2>' +
          name(v, v.id) +
          '</h2>' +
          role(v) +
          '<form id="clue">' +
          field('text', 'Your answer', 80) +
          submit('Lock answer &amp; pass', 'lock') +
          '</form>' +
          hide
        break
      }
      if (v.settings.mode !== 'Spoken')
        html +=
          '<form id="clue">' +
          field('text', 'Your clue', 48, 'Type a subtle clue…') +
          submit('Submit &amp; pass', 'send') +
          '</form>'
      if (v.settings.mode !== 'Typed' && v.settings.system === 'Sequential')
        html += btn('spoken', 'I gave my clue aloud', 'chat')
      html += btn('skip', 'Skip clue', '', 'plain') + hide
      break
    case 'Discussion':
      if (v.deciding) {
        html = heading + '<h2>' + name(v, v.id) + '</h2>' + decisions(v) + hide
        break
      }
      html =
        heading +
        (odd
          ? '<h2>Discuss the answers</h2>' + majority(v)
          : '<h2>Discuss the clues</h2><p>Clue Round ' +
            v.pass +
            ' complete. Discuss the clues together or write a shared message.</p>') +
        discussion(v, true, 'vote') +
        '<div class="log" role="log">' +
        (v.chat.map((c) => '<p><b>' + name(v, c.id) + '</b> ' + esc(c.text) + '</p>').join('') ||
          '<small>No messages yet.</small>') +
        '</div>' +
        '<form id="discuss"><label>Speaking as<select name="who">' +
        v.players
          .filter((p) => v.active.includes(p.id))
          .map((p) => '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>')
          .join('') +
        '</select></label>' +
        field('text', 'Message', 200) +
        submit('Add message', 'send') +
        '</form>'
      break
    case 'Voting':
      html = heading + '<h2>' + name(v, v.id) + '</h2>' + ballot(v, true) + hide
      break
    case 'Final guess':
      html =
        heading +
        '<h2>' +
        name(v, v.id) +
        '</h2><p>You were caught. Guess the secret word to steal the win.</p><form id="guess">' +
        field('text', 'Final guess', 80) +
        submit('Submit guess') +
        '</form>' +
        btn('pass', 'Pass', '', 'plain') +
        hide
      break
    case 'Results': {
      html =
        heading +
        champion(v) +
        reveal(
          v,
          '<div class="again">' +
            btn('quit', 'End local game', '', 'plain') +
            btn('lobby', v.party.champions ? 'Final standings' : 'Party lobby', '', 'primary') +
            (v.party.champions ? '' : btn('rematch', 'Same mode', 'check')) +
            '</div>',
        ) +
        overall(v) +
        '<h3>Mode scores</h3>' +
        (v.master
          ? `<p>Game Master this round · ${esc(v.master)}${v.party.champions ? '' : '<br>Next Game Master · <b>' + esc(v.nextMaster) + '</b>'}</p>`
          : '') +
        scores(v.sessionPlayers ? { ...v, players: v.sessionPlayers } : v)
      break
    }
  }
  const board =
    ['Clues', 'Discussion', 'Voting'].includes(v.phase) &&
    !(v.phase === 'Clues' && v.settings.quick)
  main.innerHTML = `<div class="${board ? 'split' : ''}" data-mode="${selectedMode}">${v.party ? progress(v) : ''}${panel(html)}
    ${board ? '<div class="local-board">' + notebook(v, true) + '</div>' : ''}</div>`
  const log = main.querySelector('.log')
  if (log) log.scrollTop = log.scrollHeight
  present(main, v, lastPublic)
  lastPublic = { phase: v.phase, stage: v.stage, out: v.out }
  window.scrollTo(0, 0)
}
main.addEventListener('focusin', (e) => {
  if (e.target.matches('#names input') && e.target.value === e.target.defaultValue)
    e.target.select()
})
main.addEventListener('input', (e) => {
  if (e.target.matches('#names input')) masterChoices()
})
main.addEventListener('change', (e) => {
  partyChange(e.target)
  if (['partySource', 'partyFirst', 'partyRotation'].includes(e.target.name)) {
    try {
      game.edit(
        e.target.name === 'partyRotation'
          ? 'rotation'
          : e.target.name === 'partyFirst'
            ? 'first'
            : 'source',
        e.target.value,
      )
      render()
    } catch (err) {
      e.target.value = game.view().party.source
      error(err.message)
    }
    return
  }
  enableVote(e.target.form)
  if (e.target.form?.id !== 'setup') return
  if (['source', 'variant'].includes(e.target.name)) wordSource(e.target)
  else {
    syncMode(e.target.form, e.target)
    if (e.target.name === 'count') names()
  }
})
main.addEventListener('submit', (e) => {
  e.preventDefault()
  const f = new FormData(e.target)
  try {
    if (e.target.id === 'setup') {
      const n = Number(f.get('count'))
      selectedMode = f.get('variant')
      game = localGame(
        Array.from({ length: n }, (_, i) => f.get('p' + i)),
        readConfig(f),
        f.get('source'),
        f.get('firstMaster') ? Number(f.get('firstMaster')) : null,
        lengthOf(f),
        f.get('rotation'),
      )
    } else if (e.target.id === 'reminder') game.remind(f.get('who'))
    else if (e.target.id === 'add') game.edit('add', f.get('name'))
    else if (e.target.id === 'custom-word') {
      game.choose(f.get('word'), f.get('hint'), f.get('third'))
    } else if (e.target.id === 'discuss') game.discuss(f.get('who'), f.get('text'))
    else game.advance(f.get('text'))
    render()
  } catch (err) {
    error(err.message)
  }
})
main.addEventListener('click', (e) => {
  const a = e.target.closest('button')?.dataset.do
  if (!a || !game) return
  try {
    switch (a) {
      case 'skip-motion':
        return skipMotion(main)
      case 'reveal':
        game.reveal()
        break
      case 'hide':
        game.hide()
        break
      case 'confirm':
        game.advance()
        break
      case 'start-decisions':
        game.startDecisions()
        break
      case 'decide-more':
        game.advance('another')
        break
      case 'decide-vote':
        game.advance('vote')
        break
      case 'next-speaker':
        game.spoken()
        break
      case 'resume':
        game.resume()
        break
      case 'spoken':
        game.advance(true)
        break
      case 'skip':
      case 'pass':
        game.advance(null)
        break
      case 'another':
        game.another()
        break
      case 'vote':
        game.vote()
        break
      case 'lobby':
        game.lobby()
        break
      case 'begin':
        game.begin()
        break
      case 'choose-mode':
        return modal('Next game', chooser(game.view()))
      case 'match-settings':
        return modal('Match settings', localSettings(game.view()))
      case 'rematch':
        game.rematch()
        break
      case 'quit':
        if (confirm('End this local session?')) setup()
        return
      default: {
        if (!a.startsWith('rename-') && !a.startsWith('remove-')) return
        const id = a.slice(7)
        const p = game.view().players.find((p) => p.id === id)
        if (a.startsWith('rename-'))
          return modal(
            'Rename participant',
            `<form id="rename">${field('name', 'Nickname', 18, 'Nickname', p.name)}${submit('Save name')}</form>`,
            id,
          )
        if (!confirm('Remove ' + p.name + ' from this party?')) return
        game.edit('remove', id)
      }
    }
    render()
  } catch (err) {
    error(err.message)
  }
})

function modal(title, body, id = '') {
  dialog.dataset.id = id
  dialog.innerHTML = `<div class="bar"><h2 id="modal-title">${title}</h2>${symbol('close', 'Close', 'close')}</div>${body}<div role="alert"></div>`
  const form = dialog.querySelector('#match-settings')
  if (form) {
    for (const key of ['capacity', 'clueTime', 'discussion', 'voting'])
      form.elements[key].closest('label').hidden = true
    syncMode(form)
  }
  dialog.showModal()
}
dialog.addEventListener('click', (e) => {
  if (e.target.closest('[data-do=close]')) dialog.close()
})
dialog.addEventListener('change', (e) => {
  partyChange(e.target)
  if (e.target.form.id === 'match-settings') syncMode(e.target.form, e.target)
})
dialog.addEventListener('close', () => {
  if (!dialog.open) dialog.replaceChildren()
})
dialog.addEventListener('submit', (e) => {
  e.preventDefault()
  const form = new FormData(e.target)
  try {
    if (e.target.id === 'selection') game.select(readChoice(form))
    else if (e.target.id === 'rename')
      game.edit('rename', { id: dialog.dataset.id, name: form.get('name') })
    else game.settings(readConfig(form))
    dialog.close()
    dialog.replaceChildren()
    render()
  } catch (err) {
    error(err.message)
  }
})
// Cover private content when the device is backgrounded, and discard the
// in-memory game on navigation so the back button cannot reopen a role.
function coverPrivateTurn() {
  if (!game || !main.querySelector('[data-do="hide"]')) return
  game.hide()
  render()
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) coverPrivateTurn()
})
document.addEventListener('freeze', coverPrivateTurn)
window.addEventListener('pagehide', () => {
  game = null
  dialog.close()
  setup()
})
setup()
