const { chromium } = require('playwright')
const { spawn } = require('node:child_process')
const assert = require('node:assert/strict')
const party = require('./party.cjs')
const real = process.env.PUBLIC_RELAY === '1'
const url = 'http://127.0.0.1:39127/'
const server = spawn('python3', ['-m', 'http.server', '39127', '--bind', '127.0.0.1'], {
  stdio: 'ignore',
})
const errors = []
const rooms = new Map()
async function pipe(route) {
  const req = route.request(),
    path = req.url(),
    post = req.method() === 'POST'
  const headers = { 'access-control-allow-origin': '*', 'content-type': 'application/octet-stream' }
  if (req.method() === 'OPTIONS') return route.fulfill({ headers })
  let queue = rooms.get(path) || []
  rooms.set(path, queue)
  const other = queue.find((x) => x.post !== post)
  if (!other) {
    const item = { route, post }
    queue.push(item)
    req
      .frame()
      .page()
      .once('close', () => {
        const i = queue.indexOf(item)
        if (i >= 0) queue.splice(i, 1)
      })
    return
  }
  queue.splice(queue.indexOf(other), 1)
  const [writer, reader] = post ? [route, other.route] : [other.route, route]
  await Promise.allSettled([
    reader.fulfill({ headers, body: writer.request().postDataBuffer() }),
    writer.fulfill({ headers, body: 'ok' }),
  ])
}
const click = (p, act) => p.locator('[data-do="' + act + '"]').click()
const form = async (p, id, text) => {
  if (text) await p.locator('#' + id + ' input[name=text]').fill(text)
  await p.locator('#' + id + ' button').click()
}
const phase = (p, title) => p.getByRole('heading', { name: title, exact: true }).first().waitFor()
async function checkPasses(p) {
  assert.equal(await p.locator('[name=passes]').count(), 0)
}
async function departures(pages) {
  const [host, guest] = pages
  await click(guest, 'leave')
  await click(guest, 'exit')
  await guest.locator('[data-do="create"]').waitFor()
  if(!await host.locator('.recap').count()){
    await host.locator('.row').getByText('Agent 1', { exact: true }).waitFor({ state: 'detached' })
    assert.equal(await host.locator('.row').count(), pages.length - 1)
  }else assert.equal(await host.locator('.ledger section:first-child > div > details').count(),pages.length)
  await click(host, 'leave')
  await click(host, 'exit')
  await Promise.all(
    pages.map(async (p) => {
      await p.locator('[data-do="create"]').waitFor()
      assert.equal(
        await p.evaluate(() => sessionStorage.getItem('underhint:' + location.pathname)),
        null,
      )
    }),
  )
  console.log(pages.length, 'players verified leave, closure and cleanup')
}
async function run(b, n, legacy = false) {
  rooms.clear()
  const pages = await Promise.all(
    Array.from({ length: n }, async (_, i) => {
      const page = await b.newPage({
        viewport: i % 2 ? { width: 375, height: 812 } : { width: 1200, height: 780 },
      })
      page.setDefaultTimeout(real ? 55000 : 18000)
      page.on('pageerror', (e) => errors.push(e.message))
      if (!real) await page.route('https://ppng.io/**', pipe)
      else
        page.on('requestfailed', (r) => console.log('relay request failed', r.failure().errorText))
      return page
    }),
  )
  // Bound parallel static requests to the loopback server. All independent
  // contexts finish loading before room creation and join concurrently.
  for (let i=0;i<n;i+=3) await Promise.all(pages.slice(i,i+3).map(p=>p.goto(url)))
  const [h, ...guests] = pages
  try {
    if (!real && n === 3) {
      await h.evaluate(() =>
        sessionStorage.setItem(
          'underhint:' + location.pathname,
          JSON.stringify({ version: 1, expires: 1, pending: { id: 'expired' } }),
        ),
      )
      await h.reload()
      await h.getByText(/last action could not be confirmed/).waitFor()
      assert.equal(
        await h.evaluate(() => sessionStorage.getItem('underhint:' + location.pathname)),
        null,
      )
    }
    if (legacy) {
      await h.evaluate(()=>sessionStorage.setItem('underhint:' + location.pathname,
        JSON.stringify({version:1,expires:Date.now()+60000,host:true})))
      await h.reload()
      await h.getByText(/saved room uses an older version/).waitFor()
      assert.equal(await h.evaluate(()=>sessionStorage.getItem('underhint:' + location.pathname)),null)
      // Simulate a host reloading an existing room after deployment.
      await h.evaluate(async () => {
        const { hostRoom } = await import('./net/session.js')
        const { save } = await import('./net/recovery.js')
        const data = hostRoom('Host')
        data.code = 'ABCD2345WXYZ6789'
        save(data)
      })
      await h.reload()
    } else {
      await click(h, 'create')
      await h.fill('[name=name]', 'Host')
      if(!real && n!==6)await h.selectOption('[name=length]','3')
      await h.click('summary')
      await checkPasses(h)
      await h.selectOption('[name=capacity]', String(n))
      await h.selectOption('[name=mode]', 'Typed')
      if (n > 3) await h.selectOption('[name=system]', 'Simultaneous')
      if (real) await h.selectOption('[name=clueTime]', '60')
      await form(h, 'create')
    }
    const code = await h.innerText('.code')
    if (legacy) assert.equal(code, 'ABCD 2345 WXYZ 6789')
    else assert.match(code, /^[A-HJ-NP-Z2-9]{4}( [A-HJ-NP-Z2-9]{4}){2}$/)
    if (!real && n === 3) {
      await h.context().grantPermissions(['clipboard-read', 'clipboard-write'])
      await h.bringToFront()
      await click(h, 'copy')
      await h.getByText('Room code copied', { exact: true }).waitFor()
      assert.equal(await h.evaluate(() => navigator.clipboard.readText()), code)
    }
    await Promise.all(
      guests.map(async (p, i) => {
        await click(p, 'join')
        await p.fill('[name=name]', 'Agent ' + (i + 1))
        const input = p.getByPlaceholder('XXXX XXXX XXXX', { exact: true })
        if (!real && n === 3 && i === 0) {
          await input.fill('ABCD 2345 WXY')
          await form(p, 'join')
          await p.locator('#error').filter({ hasText: '12-character' }).waitFor()
        }
        await input.fill(i === 0 ? code.toLowerCase().replaceAll(' ', '-') : code)
        await form(p, 'join')
        await click(p, 'ready')
      }),
    )
    await h.getByRole('button', { name: 'Start game' }).waitFor()
    await Promise.all(guests.map(async (p) => assert.equal(await p.innerText('.code'), code)))
    console.log(n, 'players connected', real ? 'public' : 'simulated', legacy ? 'legacy' : '12-char')
    if (real && process.env.FULL_ROUND !== '1') {
      await departures(pages)
      return
    }
    await click(h, 'start')
    await Promise.all(pages.map((p) => phase(p, 'Private role')))
    const roles = await Promise.all(pages.map((p) => p.innerText('.role h2')))
    const spy = roles.findIndex((r) => /imposter/i.test(r))
    assert.equal(roles.filter((r) => /imposter/i.test(r)).length, 1)
    const word = await pages[spy === 0 ? 1 : 0].innerText('.role strong')
    if (n === 3 && !real) {
      // Recover a pre-update one-pass host without changing the private cards.
      rooms.clear()
      await h.addInitScript(() => {
        const key = 'underhint:' + location.pathname
        const data = JSON.parse(sessionStorage.getItem(key))
        if (data?.host && data.game.phase === 'Role') {
          data.game.settings.passes = 1
          sessionStorage.setItem(key, JSON.stringify(data))
        }
      })
      await Promise.all(pages.map((p) => p.reload()))
      await Promise.all(pages.map((p) => phase(p, 'Private role')))
      assert.equal(await pages[spy === 0 ? 1 : 0].innerText('.role strong'), word)
    }
    const width = async (p) =>
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await Promise.all(pages.map(width))
    await Promise.all(pages.map((p) => click(p, 'confirm')))
    const extra = !real && n === 3 && !legacy
    for (const pass of extra ? [1, 2, 3, 4] : [1, 2]) {
      if (pass > 2) {
        await Promise.all(pages.map((p) => phase(p, 'Discussion')))
        assert.equal(await guests[0].locator('[data-do=another], [data-do=end]').count(), 0)
        await click(h, 'another')
        if (pass === 3) {
          await guests[0].locator('.clue-progress').filter({ hasText: 'Clue Round 3' }).waitFor()
          rooms.clear()
          await Promise.all(pages.map((p) => p.reload()))
        }
      }
      await Promise.all(
        pages.map(async (p, i) => {
          await p.locator('.clue-progress').filter({ hasText: 'Clue Round ' + pass }).waitFor()
          assert.equal(await p.locator('[data-do=end], #vote').count(), 0)
          await form(p, 'clue', 'Clue ' + pass + ' ' + i)
        }),
      )
    }
    await Promise.all(pages.map((p) => phase(p, 'Discussion')))
    await form(guests[0], 'chat', '<b>private test</b>')
    await h.getByText('<b>private test</b>').waitFor()
    await click(h, 'end')
    await Promise.all(
      pages.map(async (p, i) => {
        await phase(p, 'Voting')
        const name =
          spy === i ? (spy === 0 ? 'Agent 1' : 'Host') : spy === 0 ? 'Host' : 'Agent ' + spy
        await p.getByLabel(name, { exact: true }).check()
        await form(p, 'vote')
      }),
    )
    await form(pages[spy], 'guess', word)
    await Promise.all(
      pages.map(async (p) => {
        await phase(p, 'Results')
        await phase(p, 'Imposters win')
        await width(p)
      }),
    )
    await click(h, 'rematch')
    await Promise.all(pages.map((p) => phase(p, 'Room lobby')))
    console.log(n, 'players completed typed round and rematch')
    if(!real && !legacy && n!==6)await party.online(pages, { rooms, phase, form, code })
    await departures(pages)
  } catch (e) {
    console.error(
      'Phases',
      await Promise.all(
        pages.map((p) =>
          p
            .locator('main h2')
            .first()
            .textContent({ timeout: 500 })
            .catch(() => '-'),
        ),
      ),
      errors,
    )
    throw e
  } finally {
    await Promise.all(pages.map((p) => p.close()))
  }
}
async function runLocal(b, final) {
  const viewport = final ? { width: 768, height: 1024 } : { width: 375, height: 812 }
  const p = await b.newPage({ viewport, isMobile: true, hasTouch: true })
  const requests = []
  const names = ['Alex & Jo', 'Player 2', 'Player 3']
  const player = () => p.locator('main h2').first().textContent()
  async function covered(expected) {
    const button = p.locator('[data-do=reveal]')
    await button.waitFor()
    const label = await button.textContent()
    assert.ok(names.includes(label))
    if (expected) assert.equal(label, expected)
    assert.equal((await p.locator('body').innerText()).trim(), label)
    assert.equal(await p.locator('main > *').count(), 1)
    assert.equal(await p.locator('main input, main .role, main .local-board').count(), 0)
    assert.equal(await p.locator('body').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(0, 0, 0)')
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    return label
  }
  async function reveal(expected) {
    const label = await covered(expected)
    await p.getByRole('button', { name: label, exact: true }).tap()
    assert.equal(await player(), label)
    return label
  }
  p.on('request', r => { if (r.url().startsWith('https://ppng.io/')) requests.push(r.url()) })
  p.on('pageerror', e => errors.push(e.message))
  try {
    await p.goto(url)
    await p.getByRole('link', { name: /Pass & Play/ }).click()
    await checkPasses(p)
    const passes = final ? 4 : 2
    await p.selectOption('[name=count]', '3')
    await p.fill('[name=p0]', names[0])
    await p.click('summary')
    await p.selectOption('[name=mode]', 'Typed')
    await p.selectOption('[name=final]', String(final))
    await form(p, 'setup')
    await covered(names[0])
    await p.touchscreen.tap(8, 8)
    let spy, word
    for (const name of names) {
      await reveal(name)
      if (name === names[0]) {
        await click(p, 'hide')
        await reveal(name)
        // Simulate lifecycle events explicitly since headless tabs stay visible.
        await p.evaluate(() => document.dispatchEvent(new Event('freeze')))
        await reveal(name)
        await p.evaluate(() => {
          Object.defineProperty(document, 'hidden', { value: true, configurable: true })
          document.dispatchEvent(new Event('visibilitychange'))
          delete document.hidden
        })
        await reveal(name)
      }
      if (await p.locator('.role h2').textContent() === 'Imposter') spy = name
      else word = await p.locator('.role strong').textContent()
      await click(p, 'confirm')
    }
    assert.ok(spy && word)
    for (let pass = 1; pass <= passes; pass++) {
      if (pass > 2) await click(p, 'another')
      for (let i = 0; i < 3; i++) {
        await reveal()
        assert.equal(await p.innerText('.clue-progress'), 'Clue Round ' + pass)
        await form(p, 'clue', 'Sample clue ' + pass + ' ' + i)
      }
    }
    await phase(p, 'Discuss the clues')
    await click(p, 'vote')
    for (let i = 0; i < 3; i++) {
      const voter = await reveal()
      assert.equal(await p.locator('.role h2, input:checked').count(), 0)
      const target = voter === spy ? names.find(n=>n!==spy) : spy
      await p.getByLabel(target, { exact: true }).check()
      await form(p, 'vote')
    }
    if (final) {
      await reveal(spy)
      await form(p, 'guess', word)
    }
    await phase(p, final ? 'Imposters win' : 'Ordinary players win')
    await click(p, 'rematch')
    await covered(names[0])
    await p.reload()
    await phase(p, 'Pass & Play')
    assert.deepEqual(requests, [])
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    console.log('Local name-only handoffs, privacy, rematch and reload verified at', viewport.width)
  } finally {
    await p.close()
  }
}
async function runCustom(b, count) {
  const tablet = count === 12
  const viewport = tablet ? { width: 768, height: 1024 } : { width: 375, height: 812 }
  const p = await b.newPage({ viewport, isMobile: true, hasTouch: true })
  const requests = []
  const roster = Array.from({ length: count + 1 }, (_, i) => 'Player ' + (i + 1))
  roster[count] = 'Quizmaster'
  let names
  const text = () => p.locator('main').innerText()
  const wordField = p.locator('#custom-word [name=word]')
  const hintField = p.locator('#custom-word [name=hint]')
  const fits = async () =>
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  async function reveal(expected) {
    const button = p.locator('[data-do=reveal]')
    const name = await button.textContent()
    if (expected) assert.equal(name, expected)
    else assert.ok(names.includes(name))
    assert.equal((await p.locator('body').innerText()).trim(), name)
    assert.equal(await p.locator('main input,main .role').count(), 0)
    assert.equal(
      await p.locator('body').evaluate((el) => getComputedStyle(el).backgroundColor),
      'rgb(0, 0, 0)',
    )
    await button.tap()
    assert.equal(await p.locator('main h2').first().textContent(), name)
    return name
  }
  async function enterWord(word, hint) {
    await wordField.fill(word)
    await hintField.fill(hint)
    await form(p, 'custom-word')
  }
  p.on('request', (r) => {
    if (r.url().startsWith('https://ppng.io/')) requests.push(r.url())
  })
  p.on('pageerror', (e) => errors.push(e.message))
  try {
    await p.goto(url + 'local.html')
    await p.context().setOffline(true)
    const source = p.getByLabel('Word Source')
    const picker = p.getByLabel('First Game Master')
    assert.equal(await source.inputValue(), 'Random')
    assert.ok(await picker.isHidden())
    await checkPasses(p)
    await p.click('summary')
    await p.selectOption('[name=category]', 'Animals')
    await source.selectOption('Custom')
    assert.ok(await p.locator('[name=category]').isHidden())
    assert.ok(await p.locator('[name=hint]').isHidden())
    await source.selectOption('Random')
    assert.equal(await p.locator('[name=category]').inputValue(), 'Animals')
    await source.selectOption('Custom')
    const total = p.getByLabel('Total participants')
    assert.deepEqual(await total.locator('option').allTextContents(), Array.from({ length: 10 }, (_, i) => String(i + 4)))
    await total.selectOption(String(count + 1))
    assert.equal(await p.locator('#names input').count(), count + 1)
    assert.equal(await p.innerText('.master-field strong'), count + ' active players + 1 Game Master')
    await p.selectOption('[name=mode]', 'Typed')
    await p.selectOption('[name=final]', String(tablet))
    if (tablet) await p.selectOption('[name=imposters]', '2')
    await fits()
    await p.fill('[name=p0]', ' player 2 ')
    await form(p, 'setup')
    assert.match(await p.innerText('#error'), /different name/)
    await p.fill('[name=p0]', roster[0])
    assert.equal(await picker.inputValue(), '')
    await p.fill('[name=p' + count + ']', 'Alex & Jo')
    await picker.selectOption({ label: 'Alex & Jo' })
    await p.fill('[name=p' + count + ']', roster[count])
    assert.equal(await picker.locator('option:checked').textContent(), 'Quizmaster')
    if (tablet) {
      await total.selectOption('12')
      assert.equal(await picker.inputValue(), '')
      await total.selectOption('13')
      await p.fill('[name=p12]', roster[count])
    }
    assert.deepEqual(await picker.locator('option').allTextContents(), ['Random', ...roster])
    await form(p, 'setup')
    const master = await p.locator('[data-do=reveal]').textContent()
    assert.ok(roster.includes(master))
    if (!tablet) assert.equal(master, 'Quizmaster')
    const next = roster[(roster.indexOf(master) + 1) % roster.length]
    names = roster.filter((name) => name !== master)
    await reveal(master)
    await fits()
    await enterWord('Lantern', 'A paper Lán-tern')
    assert.match(await p.innerText('#error'), /contains the secret word/)
    await click(p, 'hide')
    await reveal(master)
    assert.equal(await wordField.inputValue(), '')
    assert.equal(await hintField.inputValue(), '')
    await wordField.fill('Draft')
    await p.evaluate(() => document.dispatchEvent(new Event('freeze')))
    await reveal(master)
    assert.equal(await wordField.inputValue(), '')
    await enterWord('Lantern', 'Glow')
    const spies = []
    for (const name of names) {
      await reveal(name)
      const imposter = (await p.locator('.role h2').textContent()) === 'Imposter'
      assert.equal(await p.locator('.role strong').textContent(), imposter ? 'Glow' : 'Lantern')
      assert.ok(!(await text()).includes(imposter ? 'Lantern' : 'Glow'))
      if (imposter) spies.push(name)
      await click(p, 'confirm')
    }
    assert.equal(spies.length, tablet ? 2 : 1)
    for (const pass of [1, 2]) {
      for (let i = 0; i < count; i++) {
        const name = await reveal()
        assert.equal(await p.innerText('.clue-progress'), 'Clue Round ' + pass)
        assert.equal(await p.locator('[data-do=vote]').count(), 0)
        if (spies.includes(name)) assert.ok(!(await text()).includes('Lantern'))
        else if (!tablet) {
          await form(p, 'clue', 'Paper lantern')
          assert.match(await p.innerText('#error'), /secret word/)
        }
        await form(p, 'clue', 'Clue ' + pass + ' ' + i)
      }
    }
    assert.ok(!/Lantern|Glow/.test(await text()))
    assert.equal(await p.getByText(master, { exact: true }).count(), 0)
    assert.equal(await p.locator('[name=who] option').count(), count)
    await click(p, 'vote')
    for (let i = 0; i < count; i++) {
      const voter = await reveal()
      assert.equal(await p.locator('input[type=radio]').count(), count - 1)
      assert.ok(!/Lantern|Glow/.test(await text()))
      assert.equal(await p.getByLabel(master, { exact: true }).count(), 0)
      await p
        .getByLabel(voter === spies[0] ? names.find((n) => !spies.includes(n)) : spies[0], {
          exact: true,
        })
        .check()
      await form(p, 'vote')
    }
    if (tablet) {
      await reveal(spies[0])
      assert.ok(!(await text()).includes('Lantern'))
      await form(p, 'guess', 'LANTERN')
    }
    await phase(p, tablet ? 'Imposters win' : 'Ordinary players win')
    assert.equal(await p.locator('tbody tr').count(), count + 1)
    assert.ok((await text()).includes('Game Master this round · ' + master))
    assert.ok((await text()).includes('Next Game Master · ' + next))
    assert.ok((await text()).includes('Lantern'))
    await fits()
    await click(p, 'rematch')
    await reveal(next)
    assert.equal(await wordField.inputValue(), '')
    assert.equal(await hintField.inputValue(), '')
    await enterWord('Glacier', 'Mountain')
    for (const name of roster.filter((name) => name !== next)) {
      await reveal(name)
      assert.ok(!/Lantern|Glow/.test(await text()))
      assert.match(await p.locator('.role strong').textContent(), /^(Glacier|Mountain)$/)
      if (name === master) break
      await click(p, 'confirm')
    }
    assert.ok(
      await p.evaluate(() =>
        [localStorage, sessionStorage].every(
          (store) => !/Lantern|Glow|Quizmaster|Glacier|Mountain/.test(JSON.stringify(store)),
        ),
      ),
    )
    assert.deepEqual(requests, [])
    console.log(
      'Offline custom round, private handoffs, scores and fresh rematch verified for',
      count,
      'active players',
    )
  } finally {
    await p.close()
  }
}
;(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
  try {
    for (const size of real ? [process.env.PUBLIC_SIZE === '6' ? 6 : 3] : [3, 6, 12])
      await run(b, size)
    if (!real) {
      await run(b, 3, true)
      await runLocal(b, false)
      await runLocal(b, true)
      await runCustom(b, 3)
      await runCustom(b, 12)
      await party.local(b, url, errors)
      await require('./presentation.cjs')(b,url)
      await require('./word.cjs')(b,url,errors)
      await require('./gameplay.cjs')(b,{url,rooms,pipe,click,phase,form,errors})
      await require('./modes.cjs')(b,{url,rooms,pipe,click,phase,form,errors})
    }
    assert.deepEqual(errors, [])
  } finally {
    await b.close()
  }
})()
  .catch((e) => {
    console.error(e.message.slice(0, 350))
    process.exitCode = 1
  })
  .finally(() => server.kill())
