const assert = require('node:assert/strict')

module.exports = async (browser, { url, rooms, pipe, click, form, phase, errors }) => {
  const pages = []
  const all = (fn) => Promise.all(pages.map(fn))
  const fits = async (p) =>
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const set = (p, key, value) => p.selectOption('[name=' + key + ']', value)
  rooms.clear()
  try {
    for (const width of [375, 768, 1280]) {
      const p = await browser.newPage({ viewport: { width, height: 812 } })
      pages.push(p)
      p.setDefaultTimeout(15000)
      p.on('pageerror', (e) => errors.push(e.message))
      await p.route('https://ppng.io/**', pipe)
      await p.goto(url)
    }
    const [h, g] = pages
    await click(h, 'create')
    await h.fill('[name=name]', 'Host')
    await h.click('summary')
    await set(h, 'preset', 'Strategic')
    assert.equal(await h.inputValue('[name=control]'), 'Democratic')
    assert.equal(await h.inputValue('[name=order]'), 'Randomised')
    assert.equal(await h.isVisible('[name=anonymous]'), false)
    await set(h, 'mode', 'Typed')
    await set(h, 'system', 'Simultaneous')
    await set(h, 'anonymous', 'true')
    await set(h, 'pack', 'Science and Technology')
    await set(h, 'prompt', 'Medium')
    await h.click('.exclusions summary')
    await h.check('input[name=exclude][value=Animals]')
    await set(h, 'difficulty', 'Hard')
    assert.equal(await h.inputValue('[name=preset]'), 'Custom')
    await form(h, 'create')
    const code = await h.innerText('.code')
    await Promise.all(
      pages.slice(1).map(async (p, i) => {
        await click(p, 'join')
        await p.fill('[name=name]', 'Guest' + i)
        await p.getByPlaceholder('XXXX XXXX XXXX', { exact: true }).fill(code)
        await form(p, 'join')
        await click(p, 'ready')
      }),
    )
    await all(async (p) => {
      const summary = await p.innerText('.game-summary')
      assert.match(summary, /Science and Technology/)
      assert.match(summary, /Medium/)
      assert.match(summary, /Animals/)
    })
    await all(fits)
    await click(h, 'start')
    await all((p) => click(p, 'confirm'))
    for (const pass of [1, 2, 3]) {
      await all((p) =>
        p
          .locator('.clue-progress')
          .filter({ hasText: 'Clue Round ' + pass })
          .waitFor(),
      )
      await form(g, 'clue', 'Early ' + pass)
      await g.getByText('Clue recorded').waitFor()
      await all(async (p) => {
        assert.doesNotMatch(
          await p.innerText('.board'),
          new RegExp('Early ' + pass + '|Guest|Host|Writing'),
        )
      })
      await Promise.all([form(h, 'clue', 'Middle ' + pass), form(pages[2], 'clue', 'Last ' + pass)])
      if (pass === 1) continue
      await all((p) => phase(p, 'Discussion'))
      await all(async (p) => {
        await fits(p)
        assert.equal(await p.locator('.anonymous-clue').count(), 3 * pass)
        assert.doesNotMatch(await p.innerText('.board'), /Guest|Host/)
      })
      if (pass === 2) {
        await click(g, 'decide-more')
        await g.getByText('Decision locked').waitFor()
        rooms.clear()
        await all((p) => p.reload())
        await g.getByText('Decision locked').waitFor()
        await click(h, 'decide-vote')
        await click(pages[2], 'decide-more')
      } else await all((p) => click(p, 'decide-vote'))
    }
    await all((p) => phase(p, 'Voting'))
    console.log(
      'Private decisions and three anonymous passes survived online reload at 375/768/1280',
    )
    await all(async (p, i) => {
      await p.goto(url + 'local.html')
      await set(p, 'count', '3')
      await p.click('summary')
      await set(p, 'preset', 'Competitive')
      assert.equal(await p.inputValue('[name=assignment]'), 'Adaptive')
      await set(p, 'preset', 'Quick Play')
      assert.equal(await p.inputValue('[name=quick]'), 'true')
      if (i) await set(p, 'control', 'Democratic')
      await form(p, 'setup')
      for (let j = 0; j < 3; j++) {
        await click(p, 'reveal')
        await click(p, 'confirm')
      }
      await fits(p)
      assert.equal(await p.locator('.spoken-board li').count(), 3)
      await form(p, 'reminder')
      assert.equal(await p.locator('main > *').count(), 1)
      await click(p, 'reveal')
      await p.locator('.role').waitFor()
      await click(p, 'hide')
      await click(p, 'reveal')
      await click(p, 'resume')
      for (let j = 0; j < 6; j++) {
        assert.equal(await p.locator('.role').count(), 0)
        assert.doesNotMatch(await p.innerText('main'), /Imposter|Ordinary|Your secret word/)
        await click(p, 'next-speaker')
      }
      if (i) {
        await click(p, 'start-decisions')
        for (let j = 0; j < 3; j++) {
          assert.equal(await p.locator('main > *').count(), 1)
          await click(p, 'reveal')
          await click(p, j ? 'decide-vote' : 'decide-more')
        }
      }
      await click(p, 'reveal')
      await p.locator('input[type=radio]').first().waitFor({ state: 'attached' })
      await fits(p)
    })
    console.log(
      'Quick spoken, private reminders, automatic and democratic handovers verified at all three widths',
    )
  } finally {
    await all((p) => p.close())
  }
}
