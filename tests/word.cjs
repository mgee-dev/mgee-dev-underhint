const assert = require('node:assert/strict')
module.exports = async (browser, url, errors) => {
  const p = await browser.newPage()
  p.setDefaultTimeout(8000)
  p.on('pageerror', (e) => errors.push(e.message))
  const set = (key, value) => p.selectOption('[name=' + key + ']', value)
  try {
    for (const [i, variant] of [
      'Classic',
      'Undercover',
      'Odd Question',
      'Double Deception',
      'Last Standing',
      'The Insider',
    ].entries()) {
      const width = [320, 768, 1280][i % 3]
      await p.setViewportSize({ width, height: 800 })
      await p.context().setOffline(false)
      await p.goto(url + 'local.html?mode=' + encodeURIComponent(variant))
      await p.context().setOffline(true)
      await p.click('summary')
      await set('pack', 'Everyday Life')
      await set('prompt', 'Medium')
      await p.click('.exclusions summary')
      await p.locator('.exclusions label:visible input:enabled').first().check()
      assert.ok(parseInt(await p.innerText('.pool-size')) >= 5)
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await set('pack', 'All')
      await set('category', 'Animals')
      assert.ok(await p.isHidden('.exclusions'))
      await set('source', 'Custom')
      for (const key of ['pack', 'category', 'prompt', 'difficulty'])
        assert.ok(await p.isHidden('[name=' + key + ']'))
      await set('source', 'Random')
      assert.equal(await p.inputValue('[name=category]'), 'Animals')
      if (variant === 'The Insider')
        assert.ok(
          await p
            .locator('[name=difficulty] option[value=Blind]')
            .evaluate((el) => el.disabled && el.hidden),
        )
      if (variant === 'Classic') await set('difficulty', 'Easy')
      await p.click('#setup button')
      await p.click('[data-do=reveal]')
      await p.locator('.role').waitFor()
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    }
    console.log(
      'Offline content filters, custom handover settings and first deals in six modes at 320/768/1280',
    )
  } finally {
    await p.close()
  }
}
