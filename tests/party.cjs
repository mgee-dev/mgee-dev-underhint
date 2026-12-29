const assert = require('node:assert/strict')
const fits = async (p) =>
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
const press = (page, key) => page.click('[data-do="' + key + '"]')
async function select(page, method, variant) {
  await press(page, 'choose-mode')
  await page.selectOption('#selection [name=method]', method)
  if (variant) await page.check('#selection input[value="' + variant + '"]')
  await page.locator('#selection button:visible').click()
}
exports.online = async (pages, { rooms, phase, form, code }) => {
  const [host, ...guests] = pages
  const all = (fn) => Promise.all(pages.map(fn))
  const reload = async () => {
    rooms.clear()
    await all((p) => p.reload())
  }
  if (pages.length === 3) {
    await reload()
    await all((p) => phase(p, 'Room lobby'))
  }
  await select(host, 'Democratic')
  await all((p) => phase(p, 'Mode vote'))
  const submitVote = async (p) => {
    await p.check('#modeVote input[value="Odd Question"]')
    await form(p, 'modeVote')
  }
  await submitVote(guests[0])
  await host.getByText('1 of ' + pages.length + ' votes locked', { exact: true }).waitFor()
  if (pages.length === 3) {
    await reload()
    await all((p) => phase(p, 'Mode vote'))
    assert.equal(await guests[0].locator('#modeVote').count(), 0)
  }
  await Promise.all([host, ...guests.slice(1)].map(submitVote))
  await all(async (p) => {
    await phase(p, 'Room lobby')
    await p.locator('.next-mode h3').filter({ hasText: 'Odd Question' }).waitFor()
    assert.equal(await p.innerText('.code'), code)
    await fits(p)
  })
  await Promise.all(guests.map((p) => press(p, 'ready')))
  await press(host, 'start')
  await all((p) => phase(p, 'Private role'))
  await all((p) => press(p, 'confirm'))
  await all(async (p, i) => {
    await phase(p, 'Answers')
    await form(p, 'clue', 'Sample ' + i)
  })
  await all((p) => phase(p, 'Discussion'))
  await press(host, 'end')
  await all(async (p, i) => {
    await phase(p, 'Voting')
    await p.getByLabel(i ? 'Host' : 'Agent 1', { exact: true }).check()
    await form(p, 'vote')
  })
  await all((p) => phase(p, 'Results'))
  await press(host, 'rematch')
  await all(async (p) => {
    await phase(p, 'Room lobby')
    assert.equal(await p.locator('.ledger section:last-child details').count(), 2)
    assert.equal(
      await p.locator('.ledger section:first-child > div > details').count(),
      pages.length,
    )
  })
  await select(host, 'Manual', 'The Insider')
  await all((p) => p.locator('.next-mode h3').filter({ hasText: 'The Insider' }).waitFor())
  await Promise.all(guests.map((p) => press(p, 'ready')))
  await press(host, 'start')
  await all((p) => phase(p, 'Private role'))
  await all((p) => press(p, 'confirm'))
  for (let round = 1; round <= 2; round++)
    await all(async (p) => {
      await p
        .locator('.clue-progress')
        .filter({ hasText: 'Clue Round ' + round + ' ·' })
        .waitFor()
      await press(p, 'skip')
    })
  await all((p) => phase(p, 'Discussion'))
  await press(host, 'end')
  await all(async (p, i) => {
    await phase(p, 'Voting')
    await p.getByLabel(i ? 'Host' : 'Agent 1', { exact: true }).check()
    await form(p, 'vote')
  })
  await all((p) => p.locator('.champion').waitFor())
  await press(host, 'recap')
  await all(async (p) => {
    await phase(p, 'Summary')
    await fits(p)
    assert.equal(await p.locator('.ledger section:last-child details').count(), 3)
    assert.equal(await p.locator('[data-do=start]').count(), 0)
  })
  console.log(pages.length, 'online seats completed a three-mode tournament in the same room')
}

exports.local = async (browser, url, errors) => {
  for (const [n, width] of [
    [3, 375],
    [6, 768],
    [12, 1280],
  ]) {
    const p = await browser.newPage({ viewport: { width, height: 840 }, hasTouch: true })
    p.setDefaultTimeout(6000)
    p.on('pageerror', (err) => errors.push(err.message))
    try {
      await p.goto(url + 'local.html')
      await p.context().setOffline(true)
      await p.selectOption('[name=length]', '3')
      await p.selectOption('[name=count]', String(n))
      await p.click('#setup button')
      for (let round = 1; round <= 3; round++) {
        await p.evaluate(() => {
          const find = (s) => document.querySelector(s)
          for (let i = 0; i < 450; i++) {
            if (find('.finish')) return
            const reveal = find('[data-do=reveal]')
            if (reveal) {
              if (document.body.innerText.trim() !== reveal.textContent || find('main input'))
                throw Error('Handoff exposed another screen')
              reveal.click()
            }
            if (find('[data-do=confirm]')) find('[data-do=confirm]').click()
            else if (find('[data-do=skip]')) find('[data-do=skip]').click()
            else if (find('#clue')) {
              find('#clue input').value = 'Example'
              find('#clue').requestSubmit()
            } else if (find('[data-do=vote]')) find('[data-do=vote]').click()
            else if (find('#vote')) {
              find('#vote input').click()
              find('#vote').requestSubmit()
            } else if (find('[data-do=pass]')) find('[data-do=pass]').click()
            else throw Error('Unexpected local screen')
          }
          throw Error('Match did not complete')
        })
        await fits(p)
        await press(p, 'lobby')
        await fits(p)
        assert.equal(await p.locator('.ledger section:last-child details').count(), round)
        if (round === 3) break
        if (round === 1) {
          await p.locator('.player-edit button').first().click()
          await p.fill('#rename input', 'Jordan')
          await p.click('#rename button')
          await select(p, 'Democratic')
          await p.evaluate((n) => {
            for (let i = 0; i < n; i++) {
              const button = document.querySelector('[data-do=reveal]')
              if (
                document.body.innerText.trim() !== button.textContent ||
                document.querySelector('main input')
              )
                throw Error('Mode votes exposed')
              button.click()
              const form = document.querySelector('#modeVote')
              if (!form.querySelector('button').disabled || form.querySelector(':checked'))
                throw Error('Vote carried over')
              form.querySelector('input[value="Odd Question"]').click()
              form.requestSubmit()
            }
          }, n)
          assert.equal(await p.innerText('.next-mode h3'), 'Odd Question')
        } else {
          await select(p, 'Random')
          assert.notEqual(await p.innerText('.next-mode h3'), 'Odd Question')
          await press(p, 'match-settings')
          await p.click('#match-settings button')
        }
        await press(p, 'begin')
      }
      assert.ok(await p.isVisible('.champion'))
      assert.equal(await p.locator('[data-do=begin]').count(), 0)
      console.log(n, 'offline seats completed a three-match tournament at', width)
    } finally {
      await p.close()
    }
  }
}
