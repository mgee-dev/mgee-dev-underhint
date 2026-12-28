import { localGame } from '../game/local.js'
import { options } from '../game/room.js'
import { esc, button as btn, submit, field, icon } from './components.js'
import { role, scores } from './screens.js'
import { load, applyPrefs } from './settings.js'

const main = document.querySelector('main')
applyPrefs(load())
let game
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
  const el = document.querySelector('#error')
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
  const { count, source, imposters } = main.querySelector('#setup').elements
  const custom = source.value === 'Custom'
  const active = Number(count.value) - Number(custom)
  for (const option of imposters.options) option.disabled = Number(option.value) * 2 >= active
  if (Number(imposters.value) * 2 >= active) imposters.value = String(Math.floor((active - 1) / 2))
  const old = [...main.querySelectorAll('#names input')].map((el) => el.value)
  main.querySelector('#names').innerHTML = Array.from({ length: Number(count.value) }, (_, i) => {
    const label = 'Player ' + (i + 1)
    return field('p' + i, label, 18, 'Nickname', old[i] ?? label)
  }).join('')
  masterChoices()
  main.querySelector('.master-field strong').textContent =
    active + ' active players + 1 Game Master'
}
function wordSource() {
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
  names()
  for (const field of [form.elements.category, form.elements.hint]) {
    field.disabled = custom
    field.closest('label').hidden = custom
  }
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
  main.innerHTML = panel(`
    <small class="accent">One device</small><h2>Pass &amp; Play</h2>
    <p>Pass the device to the person named on the black screen. Tap your name when everyone else is looking away.</p>
    <form id="setup">
      <div class="grid">
        ${select('source', 'Word Source', ['Random', 'Custom'], 'Random')}
        ${select('count', '<span class="count-label">Active players</span>', options.capacity, 5)}
      </div>
      <div id="names" class="grid"></div>
      <div class="master-field" hidden>
        <strong></strong>
        <label>First Game Master<select name="firstMaster"></select></label>
        <small>Choose who starts or leave it random. The Game Master sets the word and hint, then sits out. The next person in the list takes over each round.</small>
      </div>
      <div class="grid">
        ${select('category', 'Category', options.category, 'Random')}
        ${select('hint', 'Imposter hint', options.hint, 'Related word')}
        ${select('imposters', 'Imposters', options.imposters, 1)}
        ${select('mode', 'Communication', options.mode, 'Mixed')}
        ${select('system', 'Clue order', options.system, 'Sequential')}
        ${select('final', 'Final guess', options.final, true)}
      </div>
      <small>Give at least two rounds of clues. Local rounds have no timers. Simultaneous clues must be typed.</small>
      ${submit('Start game', 'check')}
    </form>`)
  wordSource()
}
function board(v) {
  if (!v.clues?.length) return ''
  return (
    '<section class="panel"><h3>Clue board</h3>' +
    v.clues
      .map(
        (pass, i) =>
          '<h4>Clue round ' +
          (i + 1) +
          '</h4>' +
          pass
            .map(
              (c) =>
                '<div class="row"><b>' +
                name(v, c.id) +
                '</b><span>' +
                esc(c.text ?? 'Locked') +
                '</span></div>',
            )
            .join(''),
      )
      .join('') +
    '</section>'
  )
}
function render() {
  if (!game) return setup()
  const v = game.view()
  setHandoff(v.handoff)
  if (v.handoff) {
    // Remove the previous private screen from the DOM before passing the device.
    main.innerHTML = btn('reveal', esc(v.name), 'lock', 'primary')
    window.scrollTo(0, 0)
    return
  }
  const heading = '<small class="accent">Round ' + v.round + ' · ' + esc(v.phase) + '</small>'
  const hide = btn('hide', 'Hide my screen', 'lock', 'plain')
  let html = ''
  switch (v.phase) {
    case 'Choose word':
      html = `
        <small class="accent">Game Master · Round ${v.round}</small>
        <h2>${esc(v.name)}</h2>
        <p>Keep this screen private. Ordinary players see the secret word. Imposters see only your hint.</p>
        <form id="custom-word" autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="off">
          ${field('word', 'Secret word', 80, 'Enter a word or phrase')}
          ${field('hint', 'Imposter hint', 48, 'Give a related hint')}
          <small>Leave the secret word out of the hint. Hiding this screen clears both fields.</small>
          ${submit('Lock word &amp; pass', 'lock')}
        </form>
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
      html =
        heading +
        '<h2>' +
        name(v, v.id) +
        '</h2><p class="clue-progress">Clue Round ' +
        v.pass +
        '</p>' +
        role(v)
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
      html =
        heading +
        '<h2>Discuss the clues</h2><p>Clue Round ' +
        v.pass +
        ' complete. Discuss the clues together or write a shared message.</p>' +
        '<div class="log" role="log">' +
        (v.chat.map((c) => '<p><b>' + name(v, c.id) + '</b> ' + esc(c.text) + '</p>').join('') ||
          '<small>No messages yet.</small>') +
        '</div>' +
        '<form id="discuss"><label>Speaking as<select name="who">' +
        v.players
          .map((p) => '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>')
          .join('') +
        '</select></label>' +
        field('text', 'Message', 200) +
        submit('Add message', 'send') +
        '</form>' +
        (v.canExtend ? btn('another', 'Another clue round') : '<p>The clue board is full.</p>') +
        btn('vote', 'Start voting', 'lock', 'primary')
      break
    case 'Voting':
      html =
        heading +
        '<h2>' +
        name(v, v.id) +
        '</h2><p>Vote for one other player. Your vote stays hidden until the reveal.</p><form id="vote">' +
        v.players
          .filter((p) => p.id !== v.id)
          .map(
            (p) =>
              '<label class="choice"><input type="radio" name="text" value="' +
              esc(p.id) +
              '" required>' +
              esc(p.name) +
              '</label>',
          )
          .join('') +
        submit('Lock vote &amp; pass', 'lock') +
        '</form>' +
        hide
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
      const r = v.result
      html =
        heading +
        '<h2>' +
        (r.spyWin ? 'Imposters win' : 'Ordinary players win') +
        '</h2><dl><dt>Secret word</dt><dd>' +
        esc(r.word) +
        '</dd><dt>Hint</dt><dd>' +
        esc(r.hint) +
        '</dd><dt>Imposters</dt><dd>' +
        r.spies.map((id) => name(v, id)).join(', ') +
        '</dd><dt>Accused</dt><dd>' +
        (r.accused ? name(v, r.accused) : 'No clear vote') +
        '</dd>' +
        (r.guess ? '<dt>Final guess</dt><dd>' + esc(r.guess) + '</dd>' : '') +
        '</dl><h3>Votes</h3>' +
        v.order
          .map(
            (id) =>
              '<div class="row"><b>' +
              name(v, id) +
              '</b><span>' +
              (r.votes[id] ? name(v, r.votes[id]) : 'Abstained') +
              '</span></div>',
          )
          .join('') +
        '<h3>Session scores</h3>' +
        (v.master
          ? `<p>Game Master this round · ${esc(v.master)}<br>Next Game Master · <b>${esc(v.nextMaster)}</b></p>`
          : '') +
        scores(v.sessionPlayers ? { ...v, players: v.sessionPlayers } : v) +
        btn('rematch', 'Next round', 'check', 'primary') +
        btn('quit', 'End local game', '', 'plain')
      break
    }
  }
  main.innerHTML =
    panel(html) +
    (['Clues', 'Discussion', 'Voting'].includes(v.phase)
      ? '<div class="local-board">' + board(v) + '</div>'
      : '')
  window.scrollTo(0, 0)
}
main.addEventListener('input', (e) => {
  if (e.target.matches('#names input')) masterChoices()
})
main.addEventListener('change', (e) => {
  if (e.target.name === 'count') names()
  if (e.target.name === 'source') wordSource()
})
main.addEventListener('submit', (e) => {
  e.preventDefault()
  const f = new FormData(e.target)
  try {
    if (e.target.id === 'setup') {
      const n = Number(f.get('count'))
      game = localGame(
        Array.from({ length: n }, (_, i) => f.get('p' + i)),
        {
          imposters: Number(f.get('imposters')),
          category: f.get('category') ?? 'Random',
          hint: f.get('hint') ?? 'Related word',
          mode: f.get('mode'),
          system: f.get('system'),
          final: f.get('final') === 'true',
        },
        f.get('source'),
        f.get('firstMaster') ? Number(f.get('firstMaster')) : null,
      )
    } else if (e.target.id === 'custom-word') {
      game.choose(f.get('word'), f.get('hint'))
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
      case 'reveal':
        game.reveal()
        break
      case 'hide':
        game.hide()
        break
      case 'confirm':
        game.advance()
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
      case 'rematch':
        game.rematch()
        break
      case 'quit':
        if (confirm('End this local session?')) setup()
        return
      default:
        return
    }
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
  setup()
})
setup()
