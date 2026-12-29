import { gameSummary } from './gameplay.js'
import { nextMode, progress, ledger, poll, champion, recap, overall } from './party.js'
import { summary, discussion, history, majority, ballot, reveal } from './mode.js'
import { badge } from './presentation.js'
import { modes, minimum, rules } from '../game/modes.js'
import { esc, icon, button as btn, symbol, submit, pretty, field } from './components.js'
import { ranking } from '../game/scoring.js'

export const passLink = (mode) =>
  `<a class="local-link" href="./local.html${mode ? '?mode=' + encodeURIComponent(mode) : ''}">${icon('phone')}Pass &amp; Play <small>One device</small>${icon('arrow')}</a>`
export const home = `<section class="hero"><div class="art"></div>
<div class="pitch">
<div class="kicker">Social deduction game</div>
<h1>UNDER<span>HINT</span></h1>
<p>Give a clue. Blend in. Find the imposter.</p>
<div class="launch">
<div class="rule">${icon('globe')}Online</div>
<div class="actions">${btn('create', 'Create room', 'plus', 'primary')}${btn('join', 'Join room', 'enter')}</div>
${passLink()}
</div></div></section>
<section class="catalog"><h2 class="rule">Game modes</h2>
<div class="modes">${Object.entries(modes)
  .map(
    ([key, m]) =>
      `<button data-do="inspect" data-mode="${key}">${badge(key)}<span>${key}</span><small>${m.min}+ players · ${m.level}</small></button>`,
  )
  .join('')}</div></section>`
const person = (v, id, local = false) =>
  esc(v.players.find((p) => p.id === id)?.name) + (!local && id === v.id ? ' (you)' : '')
const roster = (v, host) =>
  v.players
    .map(
      (p, i) => `<div class="row"><span class="avatar">${esc([...p.name][0].toUpperCase())}</span>
<b>${person(v, p.id)}${i ? '' : ' <em>Host</em>'}</b>
<small class="state ${!p.online ? 'offline' : p.ready ? 'green' : ''}">${!p.online ? 'Offline' : p.ready ? 'Ready' : 'Waiting'}</small>
${host && i ? symbol('kick-' + p.id, 'Remove ' + p.name, 'close') : ''}</div>`,
    )
    .join('')

function lobby(v, host, code) {
  const me = v.players.find((p) => p.id === v.id),
    s = v.settings
  const needed = minimum(s) - v.players.length
  const m = rules(v)
  const ready = v.players.every((p) => p.ready && p.online)
  const missing = v.players.filter((p) => !p.online || !p.ready)
  const reason =
    needed > 0
      ? 'Need ' + needed + ' more player' + (needed === 1 ? '' : 's')
      : !ready
        ? 'Waiting for ' +
          missing.map((p) => esc(p.name) + (p.online ? '' : ' (offline)')).join(', ')
        : 'Everyone is ready'
  return `<section class="invite"><div><small>Private room code</small><div class="code">${pretty(code)}</div></div>${btn('copy', 'Copy code', 'copy')}<small>Share privately with your group.</small></section>
  ${nextMode(v, host)}<div class="split"><section class="panel">
  <h3>${icon('users')}Players <small>${v.players.length} / ${s.capacity}</small></h3>${roster(v, host)}
  <div class="bottom"><small role="status">${reason}</small>${host ? btn('start', 'Start game', 'enter', 'primary', needed > 0 || !ready) : btn('ready', me.ready ? 'Ready · Undo' : 'Ready up', 'check', me.ready ? '' : 'primary')}</div></section>
  <aside>
  <section class="panel"><h3>Room settings ${host ? symbol('rules', 'Change settings', 'gear') : ''}</h3>
  <h4>${badge(s.variant)}${esc(s.variant)}</h4><div class="mode-info">${summary(m)}</div><dl>${[
    m.pool === 'bank' && ['Category', s.category],
    [
      m.pool === 'pairs' ? 'Undercover' : m.team === 'Insider' ? 'Insider' : 'Imposters',
      s.imposters,
    ],
    m.pool === 'trios' && ['Undercover', s.undercover],
    !Object.hasOwn(m.fixed, 'hint') && ['Hint', s.hint],
    ['Communication', s.mode],
    ['Format', m.passes === 1 ? 'One private answer' : s.system + ' · 2 minimum'],
    [m.passes === 1 ? 'Answer timer' : 'Clue timer', s.clueTime ? s.clueTime + 's' : 'Unlimited'],
    s.control === 'Host' && ['Discussion', s.discussion ? s.discussion + 's' : 'Unlimited'],
    ['Voting', s.voting + 's'],
    m.guess && ['Final guess', s.final ? 'On' : 'Off'],
  ]
    .filter(Boolean)
    .map(([k, val]) => `<dt>${k}</dt><dd>${esc(val)}</dd>`)
    .join('')}</dl>${gameSummary(s)}</section></aside></div>${ledger(v)}`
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
        ? v.role === 'Group'
          ? 'Shared hint'
          : esc(v.settings.hint)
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
  return `<article data-mode="${esc(v.settings.variant)}" class="role ${spy ? 'imposter' : insider ? 'insider' : ''} ${odd ? 'question' : ''}">
    <div class="seal">${badge(spy ? 'Classic' : v.settings.variant)}</div><h2>${esc(v.role)}</h2>
    <small>${label}</small><strong>${esc(v.word || v.hint)}</strong><p>${prompt}</p></article>`
}

export function scores(v) {
  const m = rules(v)
  const columns = [
    ['wins', 'Wins'],
    ['rounds', 'Played'],
    ['ordinary', m.team === 'Insider' ? 'Group' : 'Ordinary'],
    ['imposter', m.team],
    ['correct', 'Correct votes'],
  ]
  if (m.guess) columns.push(['steals', 'Steals'])
  return `<p>${esc(v.settings.variant)} standings · Wins, then correct votes${m.guess ? ' and steals' : ''}. Each mode has separate totals.</p>
  <div class="scroll"><table><thead><tr><th>Player</th>${columns.map(([, title]) => `<th>${title}</th>`).join('')}</tr></thead><tbody>
  ${ranking(v.players)
    .map(
      (p, i) =>
        `<tr><td>${i + 1}. ${person(v, p.id)}</td>${columns.map(([key, title]) => `<td data-stat="${title}">${p[key]}</td>`).join('')}</tr>`,
    )
    .join('')}
  </tbody></table></div>`
}
export function notebook(v, local = false) {
  const odd = rules(v).passes === 1
  const current = v.phase === 'Clues'
  const simultaneous = v.settings.system === 'Simultaneous'
  return `<aside class="panel board"><h3>${icon('chat')}${odd ? 'Answers' : 'Clue board'}</h3>${v.clues
    .map((pass, i) => {
      const live = current && i === v.pass - 1
      if (v.settings.anonymous) {
        const title = odd ? 'Answers' : 'Clue Round ' + (i + 1)
        const body = live
          ? '<small>Locked until everyone finishes or time runs out.</small>'
          : pass.map((c) => `<p class="anonymous-clue">${esc(c.text)}</p>`).join('')
        return `<h4>${title}<small>Anonymous</small></h4>${body}`
      }
      const entries = new Map(pass.map((c) => [c.id, c]))
      return `<h4>${odd ? 'Private answers' : 'Clue Round ' + (i + 1)}<small>${live ? pass.length + ' / ' + v.active.length : 'Complete'}</small></h4>
    ${(live ? (v.turns ?? v.order) : simultaneous ? v.order : pass.map((c) => c.id))
      .filter((id) => entries.has(id) || (live && v.active.includes(id)))
      .map((id) => {
        const c = entries.get(id)
        const active = live && v.wait.includes(id)
        const label = c
          ? esc(c.text ?? 'Locked')
          : active
            ? odd
              ? 'Answering'
              : simultaneous
                ? 'Writing'
                : 'Giving clue'
            : 'Upcoming'
        const offline = !local && !v.players.find((p) => p.id === id).online
        return `<div class="row ${active ? 'active' : c ? 'done' : 'next'} ${c && live && c === pass.at(-1) ? 'latest' : ''}">
      ${c ? icon(c.text === undefined ? 'lock' : 'check') : '<i></i>'}<b>${person(v, id, local)}${offline ? ' <em class="offline">Offline</em>' : ''}</b><span>${label}</span></div>`
      })
      .join('')}`
    })
    .reverse()
    .join('')}</aside>`
}
const waiting = (text) => `<p role="status" class="notice confirmed">${icon('check')}${text}</p>`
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
      (v.phase === 'Voting'
        ? '<p>' +
          (v.runoff ? 'Runoff · ' : '') +
          (v.active.length - v.wait.length) +
          ' of ' +
          v.active.length +
          ' votes locked</p>'
        : '') +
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
      return `<h3 class="turn">${seq ? (mine ? 'Your turn' : person(v, v.wait[0]) + ' has the floor') : 'Everyone gives a clue'}</h3>
        <p class="clue-progress">Clue Round ${v.pass} · ${seq ? 'Sequential' : 'Revealed together'}</p>
        ${
          mine
            ? `${s.mode !== 'Spoken' ? `<form id="clue">${field('text', 'Your clue', 48, 'Type a subtle clue…')}${submit('Submit clue', 'send')}</form>` : ''}
        ${seq && s.mode !== 'Typed' ? btn('spoken', 'I gave my clue aloud', 'chat', s.mode === 'Spoken' ? 'primary' : '') : ''}
        ${btn('skip', 'Skip turn', '', 'plain')}`
            : s.anonymous || v.clues.at(-1).some((c) => c.id === v.id)
              ? waiting('Clue recorded')
              : '<p>Watch the board for your turn.</p>'
        }`
    case 'Discussion':
      return `<h3>Who seems suspicious?</h3>${odd ? majority(v) : '<p>Clue Round ' + v.pass + ' complete. Compare clues before the vote.</p>'}
      ${discussion(v, host, 'end')}${chatLog(v)}
      <form id="chat"><input aria-label="Message" required name="text" autocomplete="off" placeholder="Write a message…" maxlength="200"><button aria-label="Send message" class="primary">${icon('send')}</button></form>`
    case 'Voting':
      return ballot(v)
    case 'Final guess':
      return mine
        ? `<h3>You were caught</h3><p>Guess the secret word to steal the win.</p><form id="guess">${field('text', 'Final guess', 80)}${submit('Submit guess')}</form>${btn('pass', 'Pass', '', 'plain')}`
        : `<h3>${person(v, v.wait[0])} was caught</h3><p>The imposter has one chance to guess the word.</p>`
  }
}
function results(v, host) {
  const actions = `<div class="again">
  ${btn('scores', 'Session scoreboard', 'trophy')}${host ? (v.party.champions ? btn('recap', 'Final standings', '', 'primary') : btn('rematch', 'Party lobby', '', 'primary')) : '<p>Waiting for the host.</p>'}</div>`
  return `<section class="panel results">${champion(v)}${reveal(v, actions)}${overall(v)}</section>`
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
  const content =
    v.phase === 'Mode vote'
      ? poll(v)
      : v.phase === 'Summary'
        ? recap(v)
        : lobbyOpen
          ? lobby(v, host, code)
          : v.phase === 'Role'
            ? `<section class="panel center">${v.wait.includes(v.id) ? role(v) + btn('confirm', 'Got it', 'check', 'primary') : waiting('Role confirmed · Waiting for the group')}</section>`
            : v.phase === 'Results'
              ? results(v, host)
              : `<div class="split"><section class="panel controls">${history(v)}${controls(v, host)}</section>${notebook(v)}</div>`
  return `<section class="room" data-mode="${esc(v.settings.variant)}"><div class="bar"><div><small class="accent">${badge(v.settings.variant)}${esc(v.settings.variant)} · ${lobbyOpen ? esc(status) : 'Match ' + v.round}</small><h2>${title}</h2></div>
  ${v.deadline ? '<span role="timer" class="timer"></span>' : ''}
  <div class="tools">${v.phase !== 'Results' && v.active?.includes(v.id) ? symbol('role', 'View my role', 'eye') : ''}${symbol('scores', 'Scoreboard', 'trophy')}${lobbyOpen || v.phase === 'Summary' ? btn('leave', host ? 'End party' : 'Leave room', '', 'plain') : symbol('leave', 'Leave room', 'enter')}</div></div>
  ${progress(v)}<fieldset ${pending ? 'disabled' : ''}>${content}</fieldset><div role="status" class="pending">${pending ? 'Sending…' : ''}</div></section>`
}
