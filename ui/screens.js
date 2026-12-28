import { summary, discussion, history, majority, ballotTitle, reveal } from './mode.js'
import { minimum, rules } from '../game/modes.js'
import { esc, icon, button as btn, symbol, submit, pretty, field } from './components.js'
import { ranking } from '../game/scoring.js'

export const home = `<div class="art"></div><section class="hero">
<div class="kicker">Social deduction game</div>
<h1>UNDER<span>HINT</span></h1>
<p>Give a clue. Blend in. Find the imposter.</p>
<div class="actions">${btn('create', 'Create room', 'plus', 'primary')}${btn('join', 'Join room', 'enter')}</div>
<p class="local-entry"><a class="local-link" href="./local.html">Pass &amp; Play — one device</a></p>
<div class="facts"><span>${icon('users')}3–12 players</span><span>${icon('time')}5–10 min</span><span>${icon('chat')}Text or voice</span></div>
</section>`

const person = (v, id) =>
  esc(v.players.find((p) => p.id === id)?.name) + (id === v.id ? ' (you)' : '')
const roster = (v, host) =>
  v.players
    .map(
      (p, i) => `<div class="row"><span class="avatar">${esc([...p.name][0].toUpperCase())}</span>
<b>${person(v, p.id)}${i ? '' : ' <em>Host</em>'}</b>
<small class="${p.online && p.ready ? 'green' : ''}">${!p.online ? 'Offline' : p.ready ? 'Ready' : 'Waiting'}</small>
${host && i ? symbol('kick-' + p.id, 'Remove ' + p.name, 'close') : ''}</div>`,
    )
    .join('')

function lobby(v, host, code) {
  const me = v.players.find((p) => p.id === v.id),
    s = v.settings
  const needed = minimum(s) - v.players.length
  const m = rules(v)
  const ready = v.players.every((p) => p.ready && p.online)
  return `<div class="split"><section class="panel">
  <h3>${icon('users')}Players <small>${v.players.length} / ${s.capacity}</small></h3>${roster(v, host)}
  <div class="bottom">${host ? btn('start', needed > 0 ? 'Need ' + needed + ' more player' + (needed === 1 ? '' : 's') : ready ? 'Start game' : 'Waiting for players', '', 'primary', needed > 0 || !ready) : btn('ready', me.ready ? 'Ready · Undo' : 'Ready up', 'check', me.ready ? '' : 'primary')}</div></section>
  <aside><section class="panel"><h3>Room code ${symbol('copy', 'Copy room code', 'copy')}</h3>
  <div class="code">${pretty(code)}</div><small>Share this code privately with your group.</small></section>
  <section class="panel"><h3>Room settings ${host ? symbol('rules', 'Change settings', 'gear') : ''}</h3>
  <h4>${esc(s.variant)}</h4><div class="mode-info">${summary(m)}</div><dl>${[
    m.pool === 'bank' && ['Category', s.category],
    [
      m.pool === 'pairs' ? 'Undercover' : m.team === 'Insider' ? 'Insider' : 'Imposters',
      s.imposters,
    ],
    m.pool === 'trios' && ['Undercover', s.undercover],
    !m.fixed.hint && ['Hint', s.hint],
    ['Communication', s.mode],
    ['Format', m.passes === 1 ? 'One private answer' : s.system + ' · 2 minimum'],
    [m.passes === 1 ? 'Answer timer' : 'Clue timer', s.clueTime ? s.clueTime + 's' : 'Unlimited'],
    ['Discussion', s.discussion ? s.discussion + 's' : 'Unlimited'],
    ['Voting', s.voting + 's'],
    m.guess && ['Final guess', s.final ? 'On' : 'Off'],
  ]
    .filter(Boolean)
    .map(([k, val]) => `<dt>${k}</dt><dd>${esc(val)}</dd>`)
    .join('')}</dl></section></aside></div>`
}

export function role(v) {
  const odd = v.role === 'Your question',
    spy = v.role === 'Imposter',
    insider = v.role === 'Insider'
  const label = odd
    ? 'Answer privately'
    : v.word
      ? 'Your secret word'
      : v.hint
        ? esc(v.settings.hint)
        : 'No hint this round'
  const prompt = odd
    ? 'Give a short answer. Keep your question private.'
    : insider
      ? 'Blend in with players who only have a hint.'
      : v.role === 'Group'
        ? 'One Insider knows the word. Find them.'
        : spy
          ? 'Blend in without giving yourself away.'
          : 'Give a subtle clue. Keep your word private.'
  return `<article class="role ${spy || insider ? 'red' : ''} ${odd ? 'question' : ''}"><img src="./assets/mark.svg" width="72" alt=""><h2>${esc(v.role)}</h2>
    <small>${label}</small><strong>${esc(v.word || v.hint)}</strong><p>${prompt}</p></article>`
}
export function scores(v) {
  return `<p>${esc(v.settings.variant)} standings · Wins, then correct votes${rules(v).guess ? ' and steals' : ''}. Each mode has separate totals.</p><div class="scroll"><table><thead><tr><th>Player</th><th>Wins</th><th>Played</th><th>${rules(v).team === 'Insider' ? 'Group' : 'Ordinary'}</th><th>${rules(v).team}</th><th>Correct votes</th>${rules(v).guess ? '<th>Steals</th>' : ''}</tr></thead><tbody>${ranking(
    v.players,
  )
    .map(
      (p, i) =>
        `<tr><td>${i + 1}. ${person(v, p.id)}</td><td>${p.wins}</td><td>${p.rounds}</td><td>${p.ordinary}</td><td>${p.imposter}</td><td>${p.correct}</td>${rules(v).guess ? '<td>' + p.steals + '</td>' : ''}</tr>`,
    )
    .join('')}</tbody></table></div>`
}
function notebook(v) {
  const odd = rules(v).passes === 1
  const current = v.phase === 'Clues'
  return `<aside class="panel"><h3>${odd ? 'Answers' : 'Clue board'}</h3>${v.clues
    .map(
      (pass, i) =>
        `${odd ? '' : '<h4>Round of clues · ' + (i + 1) + '</h4>'}${v.order
          .filter((id) => pass.some((c) => c.id === id) || v.active.includes(id))
          .map((id) => {
            const c = pass.find((x) => x.id === id)
            const active = current && i === v.pass - 1 && v.wait.includes(id)
            return `<div class="row ${active ? 'active' : ''}"><b>${person(v, id)}${v.players.find((p) => p.id === id).online ? '' : ' · offline'}</b><span>${c ? esc(c.text ?? 'Locked') : active ? 'Giving clue' : '—'}</span></div>`
          })
          .join('')}`,
    )
    .join('')}</aside>`
}
const waiting = (text) => `<p class="notice">${icon('check')}${text}</p>`
function chatLog(v) {
  return `<div class="log" role="log">${v.chat.map((c) => `<p><b>${person(v, c.id)}</b> ${esc(c.text)}</p>`).join('') || '<small>Start the discussion…</small>'}</div>`
}
function controls(v, host) {
  const s = v.settings,
    mine = v.wait.includes(v.id),
    seq = s.system === 'Sequential'
  const odd = rules(v).passes === 1
  if (!v.active.includes(v.id))
    return (
      '<h3>Spectating</h3><p>You were eliminated. Follow the remaining players here.</p>' +
      (v.phase === 'Discussion' ? chatLog(v) : '')
    )
  switch (v.phase) {
    case 'Clues':
      if (odd)
        return mine
          ? role(v) +
              '<form id="clue">' +
              field('text', 'Your answer', 80) +
              submit('Lock answer', 'lock') +
              '</form>'
          : waiting('Answer locked · Waiting for the group')
      return `<h3>${seq ? (mine ? 'Your turn' : person(v, v.wait[0]) + ' has the floor') : 'Everyone gives a clue'}</h3>
        <p class="clue-progress">Clue Round ${v.pass} · ${seq ? 'Sequential' : 'Revealed together'}</p>
        ${
          mine
            ? `${s.mode !== 'Spoken' ? `<form id="clue">${field('text', 'Your clue', 48, 'Type a subtle clue…')}${submit('Submit clue', 'send')}</form>` : ''}
        ${seq && s.mode !== 'Typed' ? btn('spoken', 'I gave my clue aloud', 'chat', s.mode === 'Spoken' ? 'primary' : '') : ''}
        ${btn('skip', 'Skip turn', '', 'plain')}`
            : v.clues.at(-1).some((c) => c.id === v.id)
              ? waiting('Clue recorded')
              : '<p>Watch the board for your turn.</p>'
        }`
    case 'Discussion':
      return `<h3>Who seems suspicious?</h3>${odd ? majority(v) : '<p>Clue Round ' + v.pass + ' complete. Compare clues before the vote.</p>'}
      ${chatLog(v)}
      <form id="chat"><input aria-label="Message" required name="text" autocomplete="off" placeholder="Write a message…" maxlength="200"><button aria-label="Send message" class="primary">${icon('send')}</button></form>
      ${discussion(v, host, 'end')}`
    case 'Voting':
      return `<h3>${ballotTitle(v)}</h3>${majority(v)}<p>${v.active.length - v.wait.length} of ${v.active.length} votes locked</p>${
        mine
          ? `<form id="vote">${v.players
              .filter((p) => p.id !== v.id && v.candidates.includes(p.id))
              .map(
                (p) =>
                  `<label class="choice"><input type="radio" name="text" value="${esc(p.id)}" required>${esc(p.name)}</label>`,
              )
              .join('')}${submit('Lock vote', 'lock')}</form>`
          : waiting('Your vote is locked')
      }`
    case 'Final guess':
      return mine
        ? `<h3>You were caught</h3><p>Guess the secret word to steal the win.</p><form id="guess">${field('text', 'Final guess', 80)}${submit('Submit guess')}</form>${btn('pass', 'Pass', '', 'plain')}`
        : `<h3>${person(v, v.wait[0])} was caught</h3><p>The imposter has one chance to guess the word.</p>`
  }
}
function results(v, host) {
  return `<section class="panel">${reveal(v)}
  ${btn('scores', 'Session scoreboard', 'trophy')}${host ? btn('rematch', 'Play again', '', 'primary') : '<p>Waiting for the host to play again.</p>'}</section>`
}
export function game({ view: v, host, code, status, pending }) {
  if (!host && status !== 'Connected')
    return `<section class="panel center"><h2>${status}…</h2><p>Waiting for the host. Keep this tab open while we retry.</p>${btn('leave', 'Leave room')}</section>`
  const lobbyOpen = v.phase === 'Lobby',
    title = lobbyOpen
      ? 'Room lobby'
      : v.phase === 'Role'
        ? 'Private role'
        : v.phase === 'Clues' && rules(v).passes === 1
          ? 'Answers'
          : v.phase
  const content = lobbyOpen
    ? lobby(v, host, code)
    : v.phase === 'Role'
      ? `<section class="panel center">${v.wait.includes(v.id) ? role(v) + btn('confirm', 'Got it', 'check', 'primary') : waiting('Role confirmed · Waiting for the group')}</section>`
      : v.phase === 'Results'
        ? results(v, host)
        : `<div class="split"><section class="panel controls">${history(v)}${controls(v, host)}</section>${notebook(v)}</div>`
  return `<section class="room"><div class="bar"><div><small class="accent">${lobbyOpen ? 'Private room' : esc(v.settings.variant) + ' · Round ' + v.round}</small><h2>${title}</h2></div>
  ${v.deadline ? '<span class="timer"></span>' : ''}
  <div class="tools">${!lobbyOpen && v.phase !== 'Results' && v.active.includes(v.id) ? symbol('role', 'View my role', 'eye') : ''}${symbol('scores', 'Scoreboard', 'trophy')}${symbol('leave', 'Leave room', 'enter')}</div></div>
  <fieldset ${pending ? 'disabled' : ''}>${content}</fieldset><div role="status" class="pending">${pending ? 'Sending…' : ''}</div></section>`
}
